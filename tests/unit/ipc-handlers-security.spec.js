import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssetHandlers } from '../../electron/ipc/handlers/assets.js';
import { createAnalysisHandlers } from '../../electron/ipc/handlers/analysis.js';

test('asset handler rejects malformed import payload', async () => {
  const assetHandlers = createAssetHandlers({
    importBuffer: async () => ({ ok: true }),
    archiveAsset: () => null,
    listAssets: () => []
  });

  await assert.rejects(
    () => assetHandlers.importAsset(null),
    (error) => error?.code === 'INVALID_IMPORT_PAYLOAD'
  );
});

test('analysis handler rejects malformed retry payload', async () => {
  const analysisHandlers = createAnalysisHandlers({
    retryByAssetId: () => ({ ok: true }),
    runNext: () => null
  });

  assert.throws(
    () => analysisHandlers.retryAnalysis({ assetId: '' }),
    (error) => error?.code === 'INVALID_RETRY_PAYLOAD'
  );
});
