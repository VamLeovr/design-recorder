import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAssetService } from '../../src/main/services/asset-service.js';

test('import -> duplicate reject -> archive by date flow', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-e2e-dedup-'));
  const dbPath = join(dir, 'app.db');
  const storageRoot = join(dir, 'assets');

  try {
    const service = createAssetService({ dbPath, storageRoot });

    const first = await service.importBuffer(Buffer.from('same-e2e-image'), 'flow.png');
    await assert.rejects(
      () => service.importBuffer(Buffer.from('same-e2e-image'), 'flow.png'),
      (error) => error?.code === 'DUPLICATE_ASSET'
    );

    const archived = service.archiveAsset(first.id, '2026-02-27');
    assert.equal(archived?.id, first.id);
    assert.equal(archived?.archivedDate, '2026-02-27');

    const all = service.listAssets();
    assert.equal(all.length, 1);
    assert.equal(all[0].archivedDate, '2026-02-27');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('import flow rejects non-image extension', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-e2e-type-'));
  const dbPath = join(dir, 'app.db');
  const storageRoot = join(dir, 'assets');

  try {
    const service = createAssetService({ dbPath, storageRoot });
    await assert.rejects(
      () => service.importBuffer(Buffer.from('text-file'), 'notes.md'),
      (error) => error?.code === 'UNSUPPORTED_FILE_TYPE'
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
