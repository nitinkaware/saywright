import { getCleanupModel, getTranscriptionModel } from '../shared/modelRegistry';
import type { UsageEstimate, UsageEstimateStatus } from '../shared/usage';

export interface UsageEstimateInput {
  audioDurationMs: number;
  transcriptionModel: string;
  cleanupModel: string;
  cleanupInputTokens: number;
  cleanupOutputTokens: number;
}

export function estimateUsage(input: UsageEstimateInput): UsageEstimate {
  const transcriptionCost = estimateTranscriptionCost(
    input.transcriptionModel,
    input.audioDurationMs
  );
  const cleanupCost = estimateCleanupCost(
    input.cleanupModel,
    input.cleanupInputTokens,
    input.cleanupOutputTokens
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
  const pricing = getTranscriptionModel(model)?.pricing;

  if (!pricing) {
    return null;
  }

  return roundCost((Math.max(0, audioDurationMs) / 60000) * pricing.usdPerMinute);
}

function estimateCleanupCost(model: string, inputTokens: number, outputTokens: number): number | null {
  const pricing = getCleanupModel(model)?.pricing;

  if (!pricing) {
    return null;
  }

  return roundCost(
    (Math.max(0, inputTokens) / 1_000_000) * pricing.inputUsdPerMillion +
      (Math.max(0, outputTokens) / 1_000_000) * pricing.outputUsdPerMillion
  );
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
