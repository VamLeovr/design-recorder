import test from 'node:test';
import assert from 'node:assert/strict';
import { CanvasView } from '../../src/renderer/components/CanvasView.js';

test('archives selected asset when clicking canvas blank area', async () => {
  const calls = [];
  const canvas = new CanvasView({
    assets: [{ id: 'a1', status: 'pending' }],
    archiveAsset: async ({ assetId }) => {
      calls.push(assetId);
      return { ok: true };
    }
  });

  canvas.selectAsset('a1');
  await canvas.clickBlankArea();

  assert.deepEqual(calls, ['a1']);
});
