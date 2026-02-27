import test from 'node:test';
import assert from 'node:assert/strict';
import { getAssetStatusView } from '../../src/renderer/components/AssetCard.js';

test('shows retry action for failed asset', () => {
  const view = getAssetStatusView({ id: 'a1', status: 'failed', keywords: [] });
  assert.equal(view.showRetry, true);
  assert.equal(view.label, '分析失败');
});
