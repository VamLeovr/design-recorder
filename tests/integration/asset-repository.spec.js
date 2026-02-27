import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAssetRepository } from '../../src/main/repositories/asset-repository.js';

test('asset repository stores and queries asset by sha256', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-asset-repo-'));
  const dbPath = join(dir, 'app.db');

  try {
    const repo = createAssetRepository(dbPath);
    repo.insert({
      id: 'a1',
      sha256: 'hash-1',
      originalName: 'a.png',
      filePath: '/tmp/a.png',
      width: 100,
      height: 50,
      discoveredAt: '2026-02-27T00:00:00Z',
      archivedDate: '2026-02-27',
      status: 'pending'
    });

    const asset = repo.findBySha256('hash-1');
    assert.equal(asset?.id, 'a1');
    assert.equal(asset?.status, 'pending');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
