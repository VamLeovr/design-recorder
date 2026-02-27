import { createAnalyzeJobRepository } from '../repositories/analyze-job-repository.js';
import { createAssetRepository } from '../repositories/asset-repository.js';
import { createKeywordRepository } from '../repositories/keyword-repository.js';
import { AssetStatus } from '../../shared/types.js';

const DEFAULT_ANALYSIS_TIMEOUT_MS = 30_000;

function defaultAnalyze() {
  return ['#A0A0A0→#707070', '极简灰阶', '高留白', '低饱和', '秩序网格'];
}

function normalizeKeywords(rawKeywords) {
  if (!Array.isArray(rawKeywords)) {
    throw new Error('ANALYSIS_INVALID_KEYWORDS');
  }
  const keywords = rawKeywords
    .map((keyword) => String(keyword ?? '').trim())
    .filter(Boolean);
  if (keywords.length < 5) {
    throw new Error('ANALYSIS_INSUFFICIENT_KEYWORDS');
  }
  return keywords;
}

async function withTimeout(promise, timeoutMs) {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error('ANALYSIS_TIMEOUT'));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

export function createAnalysisService({ dbPath, analyzer, timeoutMs = DEFAULT_ANALYSIS_TIMEOUT_MS }) {
  const analyzeJobRepository = createAnalyzeJobRepository(dbPath);
  const assetRepository = createAssetRepository(dbPath);
  const keywordRepository = createKeywordRepository(dbPath);
  const runAnalyze = analyzer ?? (async () => defaultAnalyze());

  return {
    enqueue(assetId) {
      return analyzeJobRepository.enqueue(assetId);
    },

    async runNext() {
      const job = analyzeJobRepository.claimNextQueued();
      if (!job) return null;

      assetRepository.updateStatus(job.assetId, AssetStatus.ANALYZING);

      try {
        const rawKeywords = await withTimeout(runAnalyze(job.assetId), timeoutMs);
        const keywords = normalizeKeywords(rawKeywords);
        keywordRepository.replaceKeywords(job.assetId, keywords);
        analyzeJobRepository.markSuccess(job.id);
        assetRepository.updateStatus(job.assetId, AssetStatus.ANALYZED);
        return { jobId: job.id, state: 'success', keywords };
      } catch (error) {
        analyzeJobRepository.markFailed(job.id, error?.message ?? 'analysis_failed');
        assetRepository.updateStatus(job.assetId, AssetStatus.FAILED);
        return { jobId: job.id, state: 'failed' };
      }
    },

    markFailed(jobId, reason) {
      return analyzeJobRepository.markFailed(jobId, reason);
    },

    retry(jobId) {
      const job = analyzeJobRepository.retry(jobId);
      if (job) {
        assetRepository.updateStatus(job.assetId, AssetStatus.PENDING);
      }
      return job;
    },

    retryByAssetId(assetId) {
      const job = analyzeJobRepository.findByAssetId(assetId);
      if (!job) return this.enqueue(assetId);
      return this.retry(job.id);
    },

    getKeywordsForAsset(assetId) {
      return keywordRepository.listByAssetId(assetId);
    },

    getState(jobId) {
      return analyzeJobRepository.findById(jobId)?.state ?? null;
    },

    recoverRunningJobs() {
      return analyzeJobRepository.requeueRunningJobs();
    },

    close() {
      analyzeJobRepository.close();
      assetRepository.close();
      keywordRepository.close();
    }
  };
}
