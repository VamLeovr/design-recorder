import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function createDbClient(dbPath) {
  const db = new DatabaseSync(dbPath);
  db.exec(readFileSync(resolve(__dirname, './schema.sql'), 'utf8'));
  db.exec('PRAGMA foreign_keys = ON;');
  return {
    db,
    close() {
      db.close();
    }
  };
}
