export type UsageEstimateStatus = 'complete' | 'partial' | 'unavailable';

export interface UsageEstimate {
  audioDurationMs: number;
  transcriptionModel: string;
  cleanupModel: string;
  cleanupInputTokens: number;
  cleanupOutputTokens: number;
  estimatedTranscriptionCostUsd: number | null;
  estimatedCleanupCostUsd: number | null;
  estimatedTotalCostUsd: number | null;
  usageEstimateStatus: UsageEstimateStatus;
}

export interface UsageSummaryTotals {
  totalCostUsd: number;
  transcriptionCostUsd: number;
  cleanupCostUsd: number;
  recordedCount: number;
  partialCount: number;
  unavailableCount: number;
  totalAudioDurationMs: number;
}

export interface UsageSummary {
  today: UsageSummaryTotals;
  month: UsageSummaryTotals;
  recent: UsageEstimateRow[];
}

export interface UsageEstimateRow extends UsageEstimate {
  id: number;
  createdAt: string;
}

export const EMPTY_USAGE_TOTALS: UsageSummaryTotals = {
  totalCostUsd: 0,
  transcriptionCostUsd: 0,
  cleanupCostUsd: 0,
  recordedCount: 0,
  partialCount: 0,
  unavailableCount: 0,
  totalAudioDurationMs: 0
};

export function mapUsageFields(row: Record<string, unknown>): UsageEstimate {
  return {
    audioDurationMs: readNumber(row.audio_duration_ms),
    transcriptionModel: readString(row.transcription_model),
    cleanupModel: readString(row.cleanup_model),
    cleanupInputTokens: readNumber(row.cleanup_input_tokens),
    cleanupOutputTokens: readNumber(row.cleanup_output_tokens),
    estimatedTranscriptionCostUsd: readNullableNumber(row.estimated_transcription_cost_usd),
    estimatedCleanupCostUsd: readNullableNumber(row.estimated_cleanup_cost_usd),
    estimatedTotalCostUsd: readNullableNumber(row.estimated_total_cost_usd),
    usageEstimateStatus: readUsageEstimateStatus(row.usage_estimate_status)
  };
}

export function readNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function readNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function readUsageEstimateStatus(value: unknown): UsageEstimateStatus {
  return value === 'complete' || value === 'partial' || value === 'unavailable'
    ? value
    : 'unavailable';
}
