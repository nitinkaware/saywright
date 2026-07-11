import { app } from 'electron';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATABASE_FILE = 'saywright.db';

let db: DatabaseSync | null = null;

export async function initializeDatabase(migrations: DatabaseMigration[]): Promise<void> {
  const path = databasePath();
  await mkdir(dirname(path), { recursive: true });

  db = new DatabaseSync(path, { timeout: 1000 });
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    ) STRICT;
  `);

  runMigrations(requireDatabase(), migrations);
}

export function requireDatabase(): DatabaseSync {
  if (!db?.isOpen) {
    throw new Error('History database is not available.');
  }

  return db;
}

export function closeDatabase(): void {
  if (db?.isOpen) {
    db.close();
  }

  db = null;
}

export interface DatabaseMigration {
  id: string;
  up: (database: DatabaseSync) => void;
}

function runMigrations(database: DatabaseSync, migrations: DatabaseMigration[]): void {
  const appliedRows = database.prepare('SELECT id FROM schema_migrations').all();
  const applied = new Set(
    appliedRows.map((row) => String((row as Record<string, unknown>).id ?? ''))
  );
  const recordMigration = database.prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)');

  for (const migration of migrations) {
    if (applied.has(migration.id)) {
      continue;
    }

    database.exec('BEGIN');

    try {
      migration.up(database);
      recordMigration.run(migration.id, new Date().toISOString());
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }
}

function databasePath(): string {
  return join(app.getPath('userData'), DATABASE_FILE);
}
