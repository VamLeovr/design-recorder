import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAssetService } from '../../src/main/services/asset-service.js';
import { createAnalysisService } from '../../src/main/services/analysis-service.js';

test('import -> failed analysis -> retry -> success smoke flow', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-e2e-'));
  const dbPath = join(dir, 'app.db');
  const storageRoot = join(dir, 'assets');

  let shouldFail = true;

  try {
    const assetService = createAssetService({ dbPath, storageRoot });
    const analysisService = createAnalysisService({
      dbPath,
      analyzer: async () => {
        if (shouldFail) {
          throw new Error('analysis timeout');
        }
        return ['#112233→#445566', '玻璃质感', '高留白', '品牌蓝', '极简'];
      }
    });

    const asset = await assetService.importBuffer(Buffer.from('e2e-image'), 'e2e.png');
    const job = analysisService.enqueue(asset.id);

    const firstRun = await analysisService.runNext();
    assert.equal(firstRun?.state, 'failed');
    assert.equal(analysisService.getState(job.id), 'failed');

    shouldFail = false;
    analysisService.retry(job.id);

    const secondRun = await analysisService.runNext();
    assert.equal(secondRun?.state, 'success');

    const keywords = analysisService.getKeywordsForAsset(asset.id);
    assert.equal(keywords.length, 5);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
