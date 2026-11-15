import { getCleanupModel, getTranscriptionModel, LIVE_TRANSCRIPTION_MODEL, LIVE_TRANSCRIPTION_USD_PER_MINUTE } from '../shared/modelRegistry';
import type { UsageEstimate, UsageEstimateStatus } from '../shared/usage';

export interface UsageEstimateInput {
  audioDurationMs: number;
  transcriptionModel: string;
  cleanupModel: string;
  cleanupInputTokens: number;
  cleanupOutputTokens: number;
  cleanupServiceTier?: string;
}

export function estimateUsage(input: UsageEstimateInput): UsageEstimate {
  const transcriptionCost = estimateTranscriptionCost(
    input.transcriptionModel,
    input.audioDurationMs
  );
  const cleanupCost = estimateCleanupCost(
    input.cleanupModel,
    input.cleanupInputTokens,
    input.cleanupOutputTokens,
    input.cleanupServiceTier
  );
  const estimatedTotalCostUsd =
    transcriptionCost === null && cleanupCost === null
      ? null
      : roundCost((transcriptionCost ?? 0) + (cleanupCost ?? 0));

  return {
    audioDurationMs: Math.max(0, Math.trunc(input.audioDurationMs)),
    transcriptionModel: input.transcriptionModel,
    cleanupModel: input.cleanupModel,
    cleanupInputTokens: Math.max(0, Math.trunc(input.cleanupInputTokens)),
    cleanupOutputTokens: Math.max(0, Math.trunc(input.cleanupOutputTokens)),
    estimatedTranscriptionCostUsd: transcriptionCost,
    estimatedCleanupCostUsd: cleanupCost,
    estimatedTotalCostUsd,
    usageEstimateStatus: resolveUsageEstimateStatus(transcriptionCost, cleanupCost)
  };
}

function estimateTranscriptionCost(model: string, audioDurationMs: number): number | null {
  const usdPerMinute = model === LIVE_TRANSCRIPTION_MODEL
    ? LIVE_TRANSCRIPTION_USD_PER_MINUTE
    : getTranscriptionModel(model)?.pricing.usdPerMinute;

  if (usdPerMinute === undefined) {
    return null;
  }

  return roundCost((Math.max(0, audioDurationMs) / 60000) * usdPerMinute);
}

function estimateCleanupCost(
  model: string, inputTokens: number, outputTokens: number, serviceTier?: string
): number | null {
  const pricing = getCleanupModel(model)?.pricing;

  if (!pricing) {
    return null;
  }

  const multiplier = model === 'gpt-6-luna' && (serviceTier === 'fast' || serviceTier === 'priority') ? 2 : 1;
  return roundCost(multiplier * (
    (Math.max(0, inputTokens) / 1_000_000) * pricing.inputUsdPerMillion +
      (Math.max(0, outputTokens) / 1_000_000) * pricing.outputUsdPerMillion
  ));
}

function resolveUsageEstimateStatus(
  transcriptionCost: number | null,
  cleanupCost: number | null
): UsageEstimateStatus {
  if (transcriptionCost !== null && cleanupCost !== null) {
    return 'complete';
  }

  if (transcriptionCost !== null || cleanupCost !== null) {
    return 'partial';
  }

  return 'unavailable';
}

function roundCost(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}
