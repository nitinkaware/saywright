import type { DictationHistoryEntry } from '../shared/history';
import type { ReturnBehavior } from '../shared/settings';
import { normalizeCleanupStyle, type CleanupStyle } from '../shared/dictation';
import { mapUsageFields, type UsageEstimate } from '../shared/usage';
import { closeDatabase, initializeDatabase, requireDatabase } from './database';
import { MIGRATIONS } from './schemaMigrations';

export async function initializeHistoryStore(): Promise<void> {
  await initializeDatabase(MIGRATIONS);
}

export function addHistoryEntry(input: {
  cleanedText: string;
  cleanupStyle: CleanupStyle;
  returnBehavior: ReturnBehavior;
  pasted: boolean;
  historyLimit: number;
  usageEstimate: UsageEstimate;
}): DictationHistoryEntry {
  const database = requireDatabase();
  const createdAt = new Date().toISOString();
  const insert = database.prepare(`
    INSERT INTO dictation_history (
      cleaned_text,
      created_at,
      cleanup_style,
      return_behavior,
      pasted,
      audio_duration_ms,
      transcription_model,
      cleanup_model,
      cleanup_input_tokens,
      cleanup_output_tokens,
      estimated_transcription_cost_usd,
      estimated_cleanup_cost_usd,
      estimated_total_cost_usd,
      usage_estimate_status
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = insert.run(
    input.cleanedText,
    createdAt,
    input.cleanupStyle,
    input.returnBehavior,
    input.pasted ? 1 : 0,
    input.usageEstimate.audioDurationMs,
    input.usageEstimate.transcriptionModel,
    input.usageEstimate.cleanupModel,
    input.usageEstimate.cleanupInputTokens,
    input.usageEstimate.cleanupOutputTokens,
    input.usageEstimate.estimatedTranscriptionCostUsd,
    input.usageEstimate.estimatedCleanupCostUsd,
    input.usageEstimate.estimatedTotalCostUsd,
    input.usageEstimate.usageEstimateStatus
  );
  pruneHistory(input.historyLimit);

  return {
    id: Number(result.lastInsertRowid),
    cleanedText: input.cleanedText,
    createdAt,
    cleanupStyle: input.cleanupStyle,
    returnBehavior: input.returnBehavior,
    pasted: input.pasted,
    ...input.usageEstimate
  };
}

export function listHistory(limit: number): DictationHistoryEntry[] {
  const database = requireDatabase();
  const rows = database.prepare(`
    SELECT
      id,
      cleaned_text,
      created_at,
      cleanup_style,
      return_behavior,
      pasted,
      audio_duration_ms,
      transcription_model,
      cleanup_model,
      cleanup_input_tokens,
      cleanup_output_tokens,
      estimated_transcription_cost_usd,
      estimated_cleanup_cost_usd,
      estimated_total_cost_usd,
      usage_estimate_status
    FROM dictation_history
    ORDER BY id DESC
    LIMIT ?
  `).all(limit);

  return rows.map(mapHistoryRow);
}

export function deleteHistoryEntry(id: number): boolean {
  const database = requireDatabase();
  const result = database.prepare('DELETE FROM dictation_history WHERE id = ?').run(id);

  return result.changes > 0;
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
  closeDatabase();
}

export function safeListHistory(limit: number): DictationHistoryEntry[] {
  try {
    return listHistory(limit);
  } catch (error) {
    console.warn('Unable to load dictation history.', error);
    return [];
  }
}

function mapHistoryRow(row: unknown): DictationHistoryEntry {
  const record = row as Record<string, unknown>;
  const usage = mapUsageFields(record);

  return {
    id: record.id as number,
    cleanedText: record.cleaned_text as string,
    createdAt: record.created_at as string,
    cleanupStyle: normalizeCleanupStyle(record.cleanup_style),
    returnBehavior: record.return_behavior === 'autoPaste' ? 'autoPaste' : 'copy',
    pasted: record.pasted === 1,
    audioDurationMs: usage.audioDurationMs,
    transcriptionModel: usage.transcriptionModel,
    cleanupModel: usage.cleanupModel,
    cleanupInputTokens: usage.cleanupInputTokens,
    cleanupOutputTokens: usage.cleanupOutputTokens,
    estimatedTranscriptionCostUsd: usage.estimatedTranscriptionCostUsd,
    estimatedCleanupCostUsd: usage.estimatedCleanupCostUsd,
    estimatedTotalCostUsd: usage.estimatedTotalCostUsd,
    usageEstimateStatus: usage.usageEstimateStatus
  };
}
