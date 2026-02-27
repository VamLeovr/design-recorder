import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAssetService } from '../../src/main/services/asset-service.js';
import { createAnalysisService } from '../../src/main/services/analysis-service.js';

test('analysis service moves failed job back to queued on retry', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-analysis-'));
  const dbPath = join(dir, 'app.db');
  const storageRoot = join(dir, 'assets');

  try {
    const assetService = createAssetService({ dbPath, storageRoot });
    const asset = await assetService.importBuffer(Buffer.from('img-for-analysis'), 'test.png');
    const analysisService = createAnalysisService({ dbPath, analyzer: async () => {
      throw new Error('timeout');
    }});

    const job = analysisService.enqueue(asset.id);
    assert.equal(job.state, 'queued');

    await analysisService.runNext();
    let state = analysisService.getState(job.id);
    assert.equal(state, 'failed');

    analysisService.retry(job.id);
    state = analysisService.getState(job.id);
    assert.equal(state, 'queued');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('analysis marks job failed when analyzer exceeds timeout', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-analysis-timeout-'));
  const dbPath = join(dir, 'app.db');
  const storageRoot = join(dir, 'assets');

  try {
    const assetService = createAssetService({ dbPath, storageRoot });
    const asset = await assetService.importBuffer(Buffer.from('timeout-image'), 'timeout.png');

    const analysisService = createAnalysisService({
      dbPath,
      timeoutMs: 5,
      analyzer: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return ['#000000→#ffffff', '极简', '留白', '黑白', '结构'];
      }
    });

    const job = analysisService.enqueue(asset.id);
    const result = await analysisService.runNext();

    assert.equal(result?.state, 'failed');
    assert.equal(analysisService.getState(job.id), 'failed');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('analysis marks job failed when analyzer returns fewer than 5 keywords', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-analysis-keyword-count-'));
  const dbPath = join(dir, 'app.db');
  const storageRoot = join(dir, 'assets');

  try {
    const assetService = createAssetService({ dbPath, storageRoot });
    const asset = await assetService.importBuffer(Buffer.from('few-keywords-image'), 'few.png');

    const analysisService = createAnalysisService({
      dbPath,
      analyzer: async () => ['极简', '留白']
    });

    const job = analysisService.enqueue(asset.id);
    const result = await analysisService.runNext();

    assert.equal(result?.state, 'failed');
    assert.equal(analysisService.getState(job.id), 'failed');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
