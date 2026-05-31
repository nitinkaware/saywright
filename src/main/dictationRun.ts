import type { DictationRunInput, DictationRunResult } from '../shared/dictation';
import type { ActiveProcessingPhase } from '../shared/overlay';
import type { AppSettings, ReturnBehavior } from '../shared/settings';
import { evaluateMonthlyBudget } from '../shared/budget';
import { deliverCleanedText } from './delivery';
import { addHistoryEntry, safeListHistory } from './historyStore';
import { runTranscriptionAndCleanup } from './openaiPipeline';
import { safeGetUsageSummary } from './usageStore';
import { estimateUsage } from './usageEstimator';

export interface RunDictationContext {
  returnBehavior: ReturnBehavior;
  historyLimit: number;
  budget: Pick<
    AppSettings,
    'monthlyBudgetEnabled' | 'monthlyBudgetUsd' | 'budgetWarningThresholdPercent'
  >;
  onPhase: (phase: ActiveProcessingPhase) => void;
}

export async function runDictation(
  input: DictationRunInput,
  context: RunDictationContext
): Promise<DictationRunResult> {
  context.onPhase('transcribing');
  const { cleanedText, cleanupUsage } = await runTranscriptionAndCleanup(input, {
    afterTranscribe: () => context.onPhase('cleaning')
  });

  context.onPhase('delivering');
  const delivery = await deliverCleanedText(cleanedText, context.returnBehavior);
  const usageEstimate = estimateUsage({
    audioDurationMs: input.audioDurationMs,
    transcriptionModel: input.transcriptionModel,
    cleanupModel: input.cleanupModel,
    cleanupInputTokens: cleanupUsage.inputTokens,
    cleanupOutputTokens: cleanupUsage.outputTokens
  });

  try {
    addHistoryEntry({
      cleanedText,
      returnBehavior: delivery.behavior,
      pasted: delivery.pasted,
      historyLimit: context.historyLimit,
      usageEstimate
    });
  } catch (error) {
    console.warn('Unable to save dictation history.', error);
  }

  const usageSummary = safeGetUsageSummary();
  const budgetStatus = evaluateMonthlyBudget({
    enabled: context.budget.monthlyBudgetEnabled,
    spentUsd: usageSummary.month.totalCostUsd,
    limitUsd: context.budget.monthlyBudgetUsd,
    thresholdPercent: context.budget.budgetWarningThresholdPercent
  });

  return {
    cleanedText,
    delivery,
    history: safeListHistory(context.historyLimit),
    usageSummary,
    budgetStatus
  };
}
