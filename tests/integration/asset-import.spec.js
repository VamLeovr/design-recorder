import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAssetService } from '../../src/main/services/asset-service.js';

test('asset import rejects duplicate sha256 and keeps single record', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-import-'));
  const dbPath = join(dir, 'app.db');
  const storageRoot = join(dir, 'assets');

  try {
    const service = createAssetService({ dbPath, storageRoot });
    const first = await service.importBuffer(Buffer.from('same-image'), 'a.png');

    assert.equal(typeof first.id, 'string');

    await assert.rejects(
      () => service.importBuffer(Buffer.from('same-image'), 'a.png'),
      (error) => error?.code === 'DUPLICATE_ASSET'
    );

    const assets = service.listAssets();
    assert.equal(assets.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('asset import rejects unsupported file extension', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-import-type-'));
  const dbPath = join(dir, 'app.db');
  const storageRoot = join(dir, 'assets');

  try {
    const service = createAssetService({ dbPath, storageRoot });

    await assert.rejects(
      () => service.importBuffer(Buffer.from('not-an-image'), 'note.txt'),
      (error) => error?.code === 'UNSUPPORTED_FILE_TYPE'
    );

    assert.equal(service.listAssets().length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('asset import cleans up written file when db insert fails', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-import-cleanup-'));
  const storageRoot = join(dir, 'assets');
  const repository = {
    findBySha256: () => null,
    insert: () => {
      throw new Error('db insert failure');
    },
    close: () => {}
  };

  try {
    const service = createAssetService({
      dbPath: join(dir, 'unused.db'),
      storageRoot,
      repository
    });

    await assert.rejects(
      () => service.importBuffer(Buffer.from('rollback-needed'), 'rollback.png'),
      /db insert failure/
    );

    const files = readdirSync(storageRoot);
    assert.equal(files.length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('asset import maps sha uniqueness constraint error to duplicate asset error', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-import-constraint-'));
  const storageRoot = join(dir, 'assets');
  const repository = {
    findBySha256: () => null,
    insert: () => {
      throw new Error('SQLITE_CONSTRAINT_UNIQUE: UNIQUE constraint failed: assets.sha256');
    },
    close: () => {}
  };

  try {
    const service = createAssetService({
      dbPath: join(dir, 'unused.db'),
      storageRoot,
      repository
    });

    await assert.rejects(
      () => service.importBuffer(Buffer.from('concurrent-duplicate'), 'dup.png'),
      (error) => error?.code === 'DUPLICATE_ASSET'
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('asset import rejects oversized payload', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dr-import-large-'));
  const dbPath = join(dir, 'app.db');
  const storageRoot = join(dir, 'assets');

  try {
    const service = createAssetService({ dbPath, storageRoot });
    const oversized = Buffer.alloc(20 * 1024 * 1024 + 1, 1);

    await assert.rejects(
      () => service.importBuffer(oversized, 'large.png'),
      (error) => error?.code === 'PAYLOAD_TOO_LARGE'
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
