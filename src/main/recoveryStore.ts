import { app } from 'electron';
import { randomUUID } from 'node:crypto';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type {
  DictationFailureStage,
  DictationRecoveryRun,
  DictationRecoveryStatus
} from '../shared/recovery';
import type { ReturnBehavior } from '../shared/settings';
import { normalizeCleanupStyle, type CleanupStyle } from '../shared/dictation';
import { readNumber, readNullableNumber, readString } from '../shared/usage';
import { requireDatabase } from './database';
import { extensionFromMimeType } from './media';

export interface StoredRecoveryRun extends DictationRecoveryRun {
  audioPath: string;
}

const RECOVERY_RETENTION_DAYS = 14;
const RECOVERY_RUN_COLUMNS = `
  id,
  status,
  created_at,
  updated_at,
  audio_path,
  audio_mime_type,
  audio_duration_ms,
  audio_size_bytes,
  transcription_model,
  cleanup_model,
  cleanup_style,
  return_behavior,
  raw_text,
  failure_stage,
  failure_message,
  retry_count,
  last_retry_at
`;

export interface RecoveryRunInput {
  audioDurationMs: number;
  mimeType: string;
  transcriptionModel: string;
  cleanupModel: string;
  cleanupStyle: CleanupStyle;
  returnBehavior: ReturnBehavior;
}

export interface RecoverySession {
  run: StoredRecoveryRun;
  audioSave: Promise<number>;
}

export async function startRecoverySession(
  input: RecoveryRunInput,
  audioBuffer: ArrayBuffer
): Promise<RecoverySession> {
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const audioPath = join(recordingsDirectory(), `${id}.${extensionFromMimeType(input.mimeType)}`);

  await mkdir(dirname(audioPath), { recursive: true });

  const run = insertRecoveryRun({
    id,
    status: 'recorded',
    createdAt,
    updatedAt: createdAt,
    audioPath,
    mimeType: input.mimeType || 'audio/webm',
    audioDurationMs: Math.max(0, Math.trunc(input.audioDurationMs)),
    audioSizeBytes: null,
    transcriptionModel: input.transcriptionModel,
    cleanupModel: input.cleanupModel,
    cleanupStyle: input.cleanupStyle,
    returnBehavior: input.returnBehavior,
    rawText: null,
    failureStage: null,
    failureMessage: null,
    retryCount: 0,
    lastRetryAt: null
  });

  const audioSave = saveRecoveryAudio(id, audioPath, audioBuffer);

  return { run, audioSave };
}

export function listRecoveryRuns(): StoredRecoveryRun[] {
  const rows = requireDatabase().prepare(`
    SELECT ${RECOVERY_RUN_COLUMNS}
    FROM dictation_recovery_runs
    ORDER BY created_at DESC
  `).all();

  return rows.map(mapRecoveryRow);
}

export function toPublicRecoveryRun(run: StoredRecoveryRun): DictationRecoveryRun {
  return {
    id: run.id,
    status: run.status,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    mimeType: run.mimeType,
    audioDurationMs: run.audioDurationMs,
    audioSizeBytes: run.audioSizeBytes,
    transcriptionModel: run.transcriptionModel,
    cleanupModel: run.cleanupModel,
    cleanupStyle: run.cleanupStyle,
    returnBehavior: run.returnBehavior,
    rawText: run.rawText,
    failureStage: run.failureStage,
    failureMessage: run.failureMessage,
    retryCount: run.retryCount,
    lastRetryAt: run.lastRetryAt
  };
}

export function safeListPublicRecoveryRuns(): DictationRecoveryRun[] {
  try {
    return listRecoveryRuns().map(toPublicRecoveryRun);
  } catch (error) {
    console.warn('Unable to load dictation recovery runs.', error);
    return [];
  }
}

export function getRecoveryRun(id: string): StoredRecoveryRun | null {
  const row = requireDatabase().prepare(`
    SELECT ${RECOVERY_RUN_COLUMNS}
    FROM dictation_recovery_runs
    WHERE id = ?
  `).get(id);

  return row ? mapRecoveryRow(row) : null;
}

export function updateRecoveryStatus(id: string, status: DictationRecoveryStatus): void {
  requireDatabase().prepare(`
    UPDATE dictation_recovery_runs
    SET status = ?, updated_at = ?
    WHERE id = ?
  `).run(status, new Date().toISOString(), id);
}

export function updateRecoveryRawText(id: string, rawText: string, transcriptionModel: string): void {
  const run = getRecoveryRun(id);

  requireDatabase().prepare(`
    UPDATE dictation_recovery_runs
    SET raw_text = ?, transcription_model = ?, status = 'cleaning', updated_at = ?
    WHERE id = ?
  `).run(rawText, transcriptionModel, new Date().toISOString(), id);

  if (run) {
    clearRecoveryAudio(run);
  }
}

export function markRecoveryFailed(input: {
  id: string;
  stage: DictationFailureStage;
  message: string;
}): void {
  requireDatabase().prepare(`
    UPDATE dictation_recovery_runs
    SET status = 'failed',
      failure_stage = ?,
      failure_message = ?,
      updated_at = ?
    WHERE id = ?
  `).run(input.stage, input.message, new Date().toISOString(), input.id);
}

export function markRecoveryRetryStarted(id: string, status: DictationRecoveryStatus): boolean {
  const now = new Date().toISOString();
  const result = requireDatabase().prepare(`
    UPDATE dictation_recovery_runs
    SET status = ?,
      failure_stage = NULL,
      failure_message = NULL,
      retry_count = retry_count + 1,
      last_retry_at = ?,
      updated_at = ?
    WHERE id = ?
      AND status = 'failed'
  `).run(status, now, now, id);

  return result.changes > 0;
}

export function updateRecoveryAudioSize(id: string, size: number): void {
  requireDatabase().prepare(`
    UPDATE dictation_recovery_runs
    SET audio_size_bytes = ?, updated_at = ?
    WHERE id = ?
      AND raw_text IS NULL
  `).run(Math.max(0, Math.trunc(size)), new Date().toISOString(), id);
}

export function deleteRecoveryRun(id: string): StoredRecoveryRun | null {
  const run = getRecoveryRun(id);

  if (!run) {
    return null;
  }

  requireDatabase().prepare('DELETE FROM dictation_recovery_runs WHERE id = ?').run(id);
  deleteAudioFile(run.audioPath);

  return run;
}

export function cleanupRecoveryRuns(): void {
  markInterruptedRunsFailed();
  pruneExpiredRecoveryRuns();
}

async function saveRecoveryAudio(
  id: string,
  audioPath: string,
  audioBuffer: ArrayBuffer
): Promise<number> {
  if (getRecoveryRun(id)?.rawText) {
    return 0;
  }

  await writeFile(audioPath, Buffer.from(audioBuffer));

  const afterWrite = getRecoveryRun(id);
  if (afterWrite?.rawText) {
    deleteAudioFile(audioPath);
    return 0;
  }

  const details = await stat(audioPath);
  const result = requireDatabase().prepare(`
    UPDATE dictation_recovery_runs
    SET audio_size_bytes = ?, updated_at = ?
    WHERE id = ?
      AND raw_text IS NULL
  `).run(details.size, new Date().toISOString(), id);

  if (result.changes === 0) {
    deleteAudioFile(audioPath);
    return 0;
  }

  return details.size;
}

function clearRecoveryAudio(run: StoredRecoveryRun): void {
  if (run.audioPath) {
    deleteAudioFile(run.audioPath);
  }

  requireDatabase().prepare(`
    UPDATE dictation_recovery_runs
    SET audio_size_bytes = NULL, updated_at = ?
    WHERE id = ?
  `).run(new Date().toISOString(), run.id);
}

function insertRecoveryRun(run: StoredRecoveryRun): StoredRecoveryRun {
  requireDatabase().prepare(`
    INSERT INTO dictation_recovery_runs (
      id,
      status,
      created_at,
      updated_at,
      audio_path,
      audio_mime_type,
      audio_duration_ms,
      audio_size_bytes,
      transcription_model,
      cleanup_model,
      cleanup_style,
      return_behavior,
      raw_text,
      failure_stage,
      failure_message,
      retry_count,
      last_retry_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    run.id,
    run.status,
    run.createdAt,
    run.updatedAt,
    run.audioPath,
    run.mimeType,
    run.audioDurationMs,
    run.audioSizeBytes,
    run.transcriptionModel,
    run.cleanupModel,
    run.cleanupStyle,
    run.returnBehavior,
    run.rawText,
    run.failureStage,
    run.failureMessage,
    run.retryCount,
    run.lastRetryAt
  );

  return run;
}

function markInterruptedRunsFailed(): void {
  requireDatabase().prepare(`
    UPDATE dictation_recovery_runs
    SET status = 'failed',
      failure_stage = 'unknown',
      failure_message = 'Saywright closed before this recording finished processing. You can retry it.',
      updated_at = ?
    WHERE status IN ('recorded', 'transcribing', 'cleaning')
  `).run(new Date().toISOString());
}

function pruneExpiredRecoveryRuns(): void {
  const cutoff = new Date(Date.now() - RECOVERY_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const expiredRuns = requireDatabase().prepare(`
    SELECT
      id,
      audio_path
    FROM dictation_recovery_runs
    WHERE status = 'failed'
      AND created_at < ?
  `).all(cutoff).map((row) => row as Record<string, unknown>);

  const deleteExpired = requireDatabase().prepare('DELETE FROM dictation_recovery_runs WHERE id = ?');

  for (const run of expiredRuns) {
    deleteExpired.run(readString(run.id));
    deleteAudioFile(readString(run.audio_path));
  }
}

function deleteAudioFile(audioPath: string): void {
  void unlink(audioPath).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') {
      console.warn('Unable to delete recovery audio file.', error);
    }
  });
}

function recordingsDirectory(): string {
  return join(app.getPath('userData'), 'recordings');
}

function mapRecoveryRow(row: unknown): StoredRecoveryRun {
  const record = row as Record<string, unknown>;

  return {
    id: readString(record.id),
    status: readRecoveryStatus(record.status),
    createdAt: readString(record.created_at),
    updatedAt: readString(record.updated_at),
    audioPath: readString(record.audio_path),
    mimeType: readString(record.audio_mime_type),
    audioDurationMs: readNumber(record.audio_duration_ms),
    audioSizeBytes: readNullableNumber(record.audio_size_bytes),
    transcriptionModel: readString(record.transcription_model),
    cleanupModel: readString(record.cleanup_model),
    cleanupStyle: normalizeCleanupStyle(record.cleanup_style),
    returnBehavior: record.return_behavior === 'autoPaste' ? 'autoPaste' : 'copy',
    rawText: readNullableString(record.raw_text),
    failureStage: readFailureStage(record.failure_stage),
    failureMessage: readNullableString(record.failure_message),
    retryCount: readNumber(record.retry_count),
    lastRetryAt: readNullableString(record.last_retry_at)
  };
}

function readRecoveryStatus(value: unknown): DictationRecoveryStatus {
  return value === 'recorded' || value === 'transcribing' || value === 'cleaning' || value === 'failed'
    ? value
    : 'failed';
}

function readFailureStage(value: unknown): DictationFailureStage | null {
  return value === 'audioSave' ||
    value === 'transcription' ||
    value === 'cleanup' ||
    value === 'delivery' ||
    value === 'history' ||
    value === 'unknown'
    ? value
    : null;
}

function readNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}
