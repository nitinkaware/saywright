import type { CleanupStyle, DictationCompletionWarning, DictationRunResult } from '../shared/dictation';
import { evaluateMonthlyBudget } from '../shared/budget';
import type { AppSettings, ReturnBehavior } from '../shared/settings';
import type { CleanupUsage } from './openaiPipeline';
import { deliverCleanedText } from './delivery';
import { addHistoryEntry, safeListHistory } from './historyStore';
import { safeListPublicRecoveryRuns } from './recoveryStore';
import { safeGetUsageSummary } from './usageStore';
import { estimateUsage } from './usageEstimator';
import { logTiming } from './timing';

export interface DictationCompletionContext {
  historyLimit: number;
  budget: Pick<
    AppSettings,
    'monthlyBudgetEnabled' | 'monthlyBudgetUsd' | 'budgetWarningThresholdPercent'
  >;
}

export interface FinalizeDictationInput {
  cleanedText: string;
  cleanupStyle: CleanupStyle;
  deliveryBehavior: ReturnBehavior;
  audioDurationMs: number;
  transcriptionModel: string;
  cleanupModel: string;
  cleanupUsage: CleanupUsage;
  context: DictationCompletionContext;
  paste?: () => Promise<void>;
  onHistorySaved?: () => void;
  onHistoryFailed?: (error: unknown) => void;
}

export async function finalizeDictationSuccess(
  input: FinalizeDictationInput
): Promise<DictationRunResult> {
  const deliveryStartedAt = Date.now();
  const delivery = await deliverCleanedText(input.cleanedText, input.deliveryBehavior, input.paste);
  logTiming('delivery', deliveryStartedAt);

  const usageEstimate = estimateUsage({
    audioDurationMs: input.audioDurationMs,
    transcriptionModel: input.transcriptionModel,
    cleanupModel: input.cleanupModel,
    cleanupInputTokens: input.cleanupUsage.inputTokens,
    cleanupOutputTokens: input.cleanupUsage.outputTokens,
    cleanupServiceTier: input.cleanupUsage.serviceTier
  });

  const warnings: DictationCompletionWarning[] = [];
  const historyStartedAt = Date.now();

  try {
    addHistoryEntry({
      cleanedText: input.cleanedText,
      cleanupStyle: input.cleanupStyle,
      returnBehavior: delivery.behavior,
      pasted: delivery.pasted,
      historyLimit: input.context.historyLimit,
      usageEstimate
    });
    logTiming('history save', historyStartedAt);
    input.onHistorySaved?.();
  } catch (error) {
    console.warn('Unable to save dictation history.', error);
    warnings.push('historySaveFailed');
    input.onHistoryFailed?.(error);
  }

  const usageSummary = safeGetUsageSummary();
  const budgetStatus = evaluateMonthlyBudget({
    enabled: input.context.budget.monthlyBudgetEnabled,
    spentUsd: usageSummary.month.totalCostUsd,
    limitUsd: input.context.budget.monthlyBudgetUsd,
    thresholdPercent: input.context.budget.budgetWarningThresholdPercent
  });

  return {
    cleanedText: input.cleanedText,
    delivery,
    history: safeListHistory(input.context.historyLimit),
    recoveryRuns: safeListPublicRecoveryRuns(),
    usageSummary,
    budgetStatus,
    warnings
  };
}
