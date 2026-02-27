import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAssetService } from '../../src/main/services/asset-service.js';
import { createAnalyzeJobRepository } from '../../src/main/repositories/analyze-job-repository.js';
import { recoverAnalysisJobs } from '../../src/main/services/recovery-service.js';

test('startup recovery moves running jobs to queued', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-recover-'));
  const dbPath = join(dir, 'app.db');
  const storageRoot = join(dir, 'assets');

  try {
    const assetService = createAssetService({ dbPath, storageRoot });
    const asset = await assetService.importBuffer(Buffer.from('recover-me'), 'recover.png');

    const jobRepo = createAnalyzeJobRepository(dbPath);
    const job = jobRepo.enqueue(asset.id);
    jobRepo.claimNextQueued();

    const changes = recoverAnalysisJobs(dbPath);
    assert.ok(changes >= 1);

    const recovered = jobRepo.findById(job.id);
    assert.equal(recovered?.state, 'queued');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
