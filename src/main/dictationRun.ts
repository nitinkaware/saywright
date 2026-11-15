import type { DictationRunInput, DictationRunResult } from '../shared/dictation';
import type { ActiveProcessingPhase } from '../shared/overlay';
import type { AppSettings, ReturnBehavior } from '../shared/settings';
import { finalizeDictationSuccess } from './dictationCompletion';
import { createActiveRecovery, runRecoverablePipeline } from './dictationRecovery';
import { logTiming } from './timing';
import type { CleanupUsage, DictationPipelineOptions } from './openaiPipeline';

export interface RunDictationContext {
  returnBehavior: ReturnBehavior;
  historyLimit: number;
  budget: Pick<
    AppSettings,
    'monthlyBudgetEnabled' | 'monthlyBudgetUsd' | 'budgetWarningThresholdPercent'
  >;
  onPhase: (phase: ActiveProcessingPhase) => void;
  pipeline?: DictationPipelineOptions;
  paste?: () => Promise<void>;
}

export async function runDictation(
  input: DictationRunInput,
  context: RunDictationContext
): Promise<{ result: DictationRunResult; cleanupUsage: CleanupUsage }> {
  const totalStartedAt = Date.now();
  const recovery = createActiveRecovery(input, context.returnBehavior);

  context.onPhase('transcribing');
  const pipelineResult = await runRecoverablePipeline(input, recovery, context.onPhase, context.pipeline);

  context.onPhase('delivering');
  try {
    const result = await finalizeDictationSuccess({
      cleanedText: pipelineResult.cleanedText,
      cleanupStyle: input.cleanupStyle,
      deliveryBehavior: context.returnBehavior,
      audioDurationMs: input.audioDurationMs,
      transcriptionModel: pipelineResult.transcriptionModel,
      cleanupModel: input.cleanupModel,
      cleanupUsage: pipelineResult.cleanupUsage,
      context,
      paste: context.paste,
      onHistorySaved: recovery.finishSucceeded,
      onHistoryFailed: recovery.markHistoryFailed
    });

    logTiming('dictation total', totalStartedAt);
    return { result, cleanupUsage: pipelineResult.cleanupUsage };
  } catch (error) {
    await recovery.preserveFailed('delivery', error);
    throw error;
  }
}
