import { app } from 'electron';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { DictationHistoryEntry } from '../shared/history';
import type { ReturnBehavior } from '../shared/settings';

const DATABASE_FILE = 'wisper.db';
const MIGRATIONS = [
  {
    id: '001_create_dictation_history',
    up: (database: DatabaseSync): void => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS dictation_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          cleaned_text TEXT NOT NULL,
          created_at TEXT NOT NULL,
          return_behavior TEXT NOT NULL,
          pasted INTEGER NOT NULL DEFAULT 0
        ) STRICT;

        CREATE INDEX IF NOT EXISTS idx_dictation_history_created_at
          ON dictation_history(created_at DESC);
      `);
    }
  }
];

let db: DatabaseSync | null = null;

export async function initializeHistoryStore(): Promise<void> {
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

  runMigrations(db);
}

export function addHistoryEntry(input: {
  cleanedText: string;
  returnBehavior: ReturnBehavior;
  pasted: boolean;
  historyLimit: number;
}): DictationHistoryEntry {
  const database = requireDatabase();
  const createdAt = new Date().toISOString();
  const insert = database.prepare(`
    INSERT INTO dictation_history (cleaned_text, created_at, return_behavior, pasted)
    VALUES (?, ?, ?, ?)
  `);
  const result = insert.run(input.cleanedText, createdAt, input.returnBehavior, input.pasted ? 1 : 0);
  pruneHistory(input.historyLimit);

  return {
    id: Number(result.lastInsertRowid),
    cleanedText: input.cleanedText,
    createdAt,
    returnBehavior: input.returnBehavior,
    pasted: input.pasted
  };
}

export function listHistory(limit: number): DictationHistoryEntry[] {
  const database = requireDatabase();
  const rows = database.prepare(`
    SELECT id, cleaned_text, created_at, return_behavior, pasted
    FROM dictation_history
    ORDER BY id DESC
    LIMIT ?
  `).all(limit);

  return rows.map(readHistoryEntry);
}

export function pruneHistory(limit: number): void {
  const database = requireDatabase();
  database.prepare(`
    DELETE FROM dictation_history
    WHERE id NOT IN (
      SELECT id
      FROM dictation_history
      ORDER BY id DESC
      LIMIT ?
    )
  `).run(limit);
}

export function closeHistoryStore(): void {
  if (db?.isOpen) {
    db.close();
  }

  db = null;
}

function runMigrations(database: DatabaseSync): void {
  const appliedRows = database.prepare('SELECT id FROM schema_migrations').all();
  const applied = new Set(appliedRows.map((row) => readStringColumn(row, 'id')));
  const recordMigration = database.prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)');

  for (const migration of MIGRATIONS) {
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

function requireDatabase(): DatabaseSync {
  if (!db?.isOpen) {
    throw new Error('History database is not available.');
  }

  return db;
}

function databasePath(): string {
  return join(app.getPath('userData'), DATABASE_FILE);
}

function readHistoryEntry(row: unknown): DictationHistoryEntry {
  const record = isRecord(row) ? row : {};
  const returnBehavior = record.return_behavior === 'autoPaste' ? 'autoPaste' : 'copy';

  return {
    id: readNumberColumn(record, 'id'),
    cleanedText: readStringColumn(record, 'cleaned_text'),
    createdAt: readStringColumn(record, 'created_at'),
    returnBehavior,
    pasted: readNumberColumn(record, 'pasted') === 1
  };
}

function readStringColumn(row: unknown, column: string): string {
  if (isRecord(row) && typeof row[column] === 'string') {
    return row[column];
  }

  return '';
}

function readNumberColumn(row: unknown, column: string): number {
  if (isRecord(row) && typeof row[column] === 'number') {
    return row[column];
  }

  return 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
