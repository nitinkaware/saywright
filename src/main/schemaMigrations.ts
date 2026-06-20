import type { DatabaseMigration } from './database';

export const MIGRATIONS: DatabaseMigration[] = [
  {
    id: '001_create_dictation_history',
    up: (database): void => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS dictation_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          cleaned_text TEXT NOT NULL,
          created_at TEXT NOT NULL,
          return_behavior TEXT NOT NULL,
          pasted INTEGER NOT NULL DEFAULT 0
        ) STRICT;

      `);
    }
  },
  {
    id: '002_drop_unused_history_created_at_index',
    up: (database): void => {
      database.exec('DROP INDEX IF EXISTS idx_dictation_history_created_at;');
    }
  },
  {
    id: '003_add_usage_estimates',
    up: (database): void => {
      database.exec(`
        ALTER TABLE dictation_history ADD COLUMN audio_duration_ms INTEGER;
        ALTER TABLE dictation_history ADD COLUMN transcription_model TEXT;
        ALTER TABLE dictation_history ADD COLUMN cleanup_model TEXT;
        ALTER TABLE dictation_history ADD COLUMN cleanup_input_tokens INTEGER;
        ALTER TABLE dictation_history ADD COLUMN cleanup_output_tokens INTEGER;
        ALTER TABLE dictation_history ADD COLUMN estimated_transcription_cost_usd REAL;
        ALTER TABLE dictation_history ADD COLUMN estimated_cleanup_cost_usd REAL;
        ALTER TABLE dictation_history ADD COLUMN estimated_total_cost_usd REAL;
        ALTER TABLE dictation_history ADD COLUMN usage_estimate_status TEXT NOT NULL DEFAULT 'unavailable';
      `);
    }
  },
  {
    id: '004_create_dictation_recovery_runs',
    up: (database): void => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS dictation_recovery_runs (
          id TEXT PRIMARY KEY,
          status TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          audio_path TEXT NOT NULL,
          audio_mime_type TEXT NOT NULL,
          audio_duration_ms INTEGER NOT NULL,
          audio_size_bytes INTEGER,
          transcription_model TEXT NOT NULL,
          cleanup_model TEXT NOT NULL,
          return_behavior TEXT NOT NULL,
          raw_text TEXT,
          failure_stage TEXT,
          failure_message TEXT,
          retry_count INTEGER NOT NULL DEFAULT 0,
          last_retry_at TEXT
        ) STRICT;
      `);
    }
  },
  {
    id: '005_add_recovery_cleanup_style',
    up: (database): void => {
      database.exec(`
        ALTER TABLE dictation_recovery_runs ADD COLUMN cleanup_style TEXT NOT NULL DEFAULT 'default';
      `);
    }
  },
  {
    id: '006_add_history_cleanup_style',
    up: (database): void => {
      database.exec(`
        ALTER TABLE dictation_history ADD COLUMN cleanup_style TEXT NOT NULL DEFAULT 'default';
      `);
    }
  }
];
