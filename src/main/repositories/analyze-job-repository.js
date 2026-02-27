import { randomUUID } from 'node:crypto';
import { createDbClient } from '../db/client.js';
import { AnalyzeJobState } from '../../shared/types.js';

function toAnalyzeJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    assetId: row.asset_id,
    state: row.state,
    retryCount: row.retry_count,
    lastError: row.last_error,
    startedAt: row.started_at,
    finishedAt: row.finished_at
  };
}

export function createAnalyzeJobRepository(dbPath) {
  const client = createDbClient(dbPath);
  const { db } = client;

  const insertStmt = db.prepare(`
    INSERT INTO analyze_jobs (id, asset_id, state, retry_count, last_error, started_at, finished_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const findByIdStmt = db.prepare('SELECT * FROM analyze_jobs WHERE id=? LIMIT 1');
  const findByAssetIdStmt = db.prepare('SELECT * FROM analyze_jobs WHERE asset_id=? LIMIT 1');
  const firstQueuedStmt = db.prepare(`
    SELECT * FROM analyze_jobs WHERE state=? ORDER BY started_at IS NOT NULL, id LIMIT 1
  `);
  const toRunningStmt = db.prepare('UPDATE analyze_jobs SET state=?, started_at=?, finished_at=NULL WHERE id=?');
  const toFailedStmt = db.prepare('UPDATE analyze_jobs SET state=?, last_error=?, finished_at=? WHERE id=?');
  const toSuccessStmt = db.prepare('UPDATE analyze_jobs SET state=?, last_error=NULL, finished_at=? WHERE id=?');
  const retryStmt = db.prepare('UPDATE analyze_jobs SET state=?, retry_count=retry_count+1, last_error=NULL, started_at=NULL, finished_at=NULL WHERE id=?');
  const requeueRunningStmt = db.prepare('UPDATE analyze_jobs SET state=?, started_at=NULL, finished_at=NULL WHERE state=?');

  return {
    enqueue(assetId) {
      const existing = findByAssetIdStmt.get(assetId);
      if (existing) {
        if (existing.state !== AnalyzeJobState.QUEUED) {
          retryStmt.run(AnalyzeJobState.QUEUED, existing.id);
        }
        return this.findByAssetId(assetId);
      }
      const job = {
        id: randomUUID(),
        assetId,
        state: AnalyzeJobState.QUEUED,
        retryCount: 0,
        lastError: null,
        startedAt: null,
        finishedAt: null
      };
      insertStmt.run(job.id, job.assetId, job.state, job.retryCount, job.lastError, job.startedAt, job.finishedAt);
      return job;
    },

    claimNextQueued() {
      const queued = firstQueuedStmt.get(AnalyzeJobState.QUEUED);
      if (!queued) return null;
      toRunningStmt.run(AnalyzeJobState.RUNNING, new Date().toISOString(), queued.id);
      return this.findById(queued.id);
    },

    markFailed(jobId, reason) {
      toFailedStmt.run(AnalyzeJobState.FAILED, reason, new Date().toISOString(), jobId);
      return this.findById(jobId);
    },

    markSuccess(jobId) {
      toSuccessStmt.run(AnalyzeJobState.SUCCESS, new Date().toISOString(), jobId);
      return this.findById(jobId);
    },

    retry(jobId) {
      retryStmt.run(AnalyzeJobState.QUEUED, jobId);
      return this.findById(jobId);
    },

    requeueRunningJobs() {
      return requeueRunningStmt.run(AnalyzeJobState.QUEUED, AnalyzeJobState.RUNNING).changes;
    },

    findByAssetId(assetId) {
      return toAnalyzeJob(findByAssetIdStmt.get(assetId));
    },

    findById(jobId) {
      return toAnalyzeJob(findByIdStmt.get(jobId));
    },

    close() {
      client.close();
    }
  };
}
