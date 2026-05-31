import { EMPTY_USAGE_TOTALS, mapUsageFields, readNumber, type UsageEstimateRow, type UsageSummary, type UsageSummaryTotals } from '../shared/usage';
import { requireDatabase } from './database';

export function getUsageSummary(limit = 12): UsageSummary {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  return {
    today: getUsageTotals(todayStart),
    month: getUsageTotals(monthStart),
    recent: getRecentUsageRows(limit)
  };
}

export function safeGetUsageSummary(): UsageSummary {
  try {
    return getUsageSummary();
  } catch (error) {
    console.warn('Unable to load usage summary.', error);
    return {
      today: { ...EMPTY_USAGE_TOTALS },
      month: { ...EMPTY_USAGE_TOTALS },
      recent: []
    };
  }
}

function getUsageTotals(sinceIso: string): UsageSummaryTotals {
  const row = requireDatabase().prepare(`
    SELECT
      COUNT(*) AS recorded_count,
      COALESCE(SUM(CASE WHEN usage_estimate_status = 'partial' THEN 1 ELSE 0 END), 0) AS partial_count,
      COALESCE(SUM(CASE WHEN usage_estimate_status = 'unavailable' THEN 1 ELSE 0 END), 0) AS unavailable_count,
      COALESCE(SUM(audio_duration_ms), 0) AS total_audio_duration_ms,
      COALESCE(SUM(estimated_total_cost_usd), 0) AS total_cost_usd,
      COALESCE(SUM(estimated_transcription_cost_usd), 0) AS transcription_cost_usd,
      COALESCE(SUM(estimated_cleanup_cost_usd), 0) AS cleanup_cost_usd
    FROM dictation_history
    WHERE created_at >= ?
  `).get(sinceIso) as Record<string, unknown> | undefined;

  return {
    totalCostUsd: readNumber(row?.total_cost_usd),
    transcriptionCostUsd: readNumber(row?.transcription_cost_usd),
    cleanupCostUsd: readNumber(row?.cleanup_cost_usd),
    recordedCount: readNumber(row?.recorded_count),
    partialCount: readNumber(row?.partial_count),
    unavailableCount: readNumber(row?.unavailable_count),
    totalAudioDurationMs: readNumber(row?.total_audio_duration_ms)
  };
}

function getRecentUsageRows(limit: number): UsageEstimateRow[] {
  const rows = requireDatabase().prepare(`
    SELECT
      id,
      created_at,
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
    WHERE usage_estimate_status != 'unavailable'
    ORDER BY id DESC
    LIMIT ?
  `).all(limit);

  return rows.map((row) => {
    const record = row as Record<string, unknown>;

    return {
      id: readNumber(record.id),
      createdAt: String(record.created_at ?? ''),
      ...mapUsageFields(record)
    };
  });
}
