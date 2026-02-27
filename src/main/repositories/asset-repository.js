import { randomUUID } from 'node:crypto';
import { createDbClient } from '../db/client.js';

function toAsset(row) {
  if (!row) return null;
  return {
    id: row.id,
    sha256: row.sha256,
    originalName: row.original_name,
    filePath: row.file_path,
    width: row.width,
    height: row.height,
    discoveredAt: row.discovered_at,
    archivedDate: row.archived_date,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function createAssetRepository(dbPath) {
  const client = createDbClient(dbPath);
  const { db } = client;

  const insertStmt = db.prepare(`
    INSERT INTO assets (
      id, sha256, original_name, file_path, width, height,
      discovered_at, archived_date, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const findByShaStmt = db.prepare('SELECT * FROM assets WHERE sha256 = ? LIMIT 1');
  const findByIdStmt = db.prepare('SELECT * FROM assets WHERE id = ? LIMIT 1');
  const listStmt = db.prepare('SELECT * FROM assets ORDER BY created_at DESC');
  const archiveStmt = db.prepare('UPDATE assets SET archived_date=?, updated_at=? WHERE id=?');
  const updateStatusStmt = db.prepare('UPDATE assets SET status=?, updated_at=? WHERE id=?');
  const deleteStmt = db.prepare('DELETE FROM assets WHERE id=?');

  return {
    insert(asset) {
      const now = new Date().toISOString();
      const record = {
        id: asset.id ?? randomUUID(),
        sha256: asset.sha256,
        originalName: asset.originalName ?? null,
        filePath: asset.filePath,
        width: asset.width ?? null,
        height: asset.height ?? null,
        discoveredAt: asset.discoveredAt ?? now,
        archivedDate: asset.archivedDate ?? null,
        status: asset.status,
        createdAt: asset.createdAt ?? now,
        updatedAt: asset.updatedAt ?? now
      };

      insertStmt.run(
        record.id,
        record.sha256,
        record.originalName,
        record.filePath,
        record.width,
        record.height,
        record.discoveredAt,
        record.archivedDate,
        record.status,
        record.createdAt,
        record.updatedAt
      );

      return record;
    },

    findBySha256(sha256) {
      return toAsset(findByShaStmt.get(sha256));
    },

    findById(id) {
      return toAsset(findByIdStmt.get(id));
    },

    listAll() {
      return listStmt.all().map(toAsset);
    },

    archiveAsset(id, archivedDate) {
      archiveStmt.run(archivedDate, new Date().toISOString(), id);
      return this.findById(id);
    },

    updateStatus(id, status) {
      updateStatusStmt.run(status, new Date().toISOString(), id);
      return this.findById(id);
    },

    deleteById(id) {
      return deleteStmt.run(id).changes;
    },

    close() {
      client.close();
    }
  };
}
