import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAssetViewModels } from '../../src/renderer/hooks/useAssets.js';

test('buildAssetViewModels maps status view for assets', () => {
  const viewModels = buildAssetViewModels([
    { id: 'a1', status: 'analyzing' },
    { id: 'a2', status: 'failed' }
  ]);

  assert.equal(viewModels.length, 2);
  assert.equal(viewModels[0].view.label, '分析中');
  assert.equal(viewModels[0].view.showRetry, false);
  assert.equal(viewModels[1].view.label, '分析失败');
  assert.equal(viewModels[1].view.showRetry, true);
});
