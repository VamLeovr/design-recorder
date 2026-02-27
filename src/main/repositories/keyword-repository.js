import { randomUUID } from 'node:crypto';
import { createDbClient } from '../db/client.js';

export function createKeywordRepository(dbPath) {
  const client = createDbClient(dbPath);
  const { db } = client;
  const deleteByAssetStmt = db.prepare('DELETE FROM asset_keywords WHERE asset_id=?');
  const insertStmt = db.prepare('INSERT INTO asset_keywords (id, asset_id, keyword, sort_order, created_at) VALUES (?, ?, ?, ?, ?)');
  const listStmt = db.prepare('SELECT keyword FROM asset_keywords WHERE asset_id=? ORDER BY sort_order ASC');

  return {
    replaceKeywords(assetId, keywords) {
      const now = new Date().toISOString();
      db.exec('BEGIN');
      try {
        deleteByAssetStmt.run(assetId);
        keywords.forEach((keyword, index) => {
          insertStmt.run(randomUUID(), assetId, keyword, index, now);
        });
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return this.listByAssetId(assetId);
    },

    listByAssetId(assetId) {
      return listStmt.all(assetId).map((row) => row.keyword);
    },

    close() {
      client.close();
    }
  };
}
