import test from 'node:test';
import assert from 'node:assert/strict';
import { IPC_CHANNELS } from '../../electron/ipc/channels.js';

test('ipc contract exposes only whitelisted channels', () => {
  assert.deepEqual(IPC_CHANNELS, {
    assetsImport: 'assets:import',
    assetsArchive: 'assets:archive',
    assetsList: 'assets:list',
    analysisRetry: 'analysis:retry'
  });
});
