import type { DictationRunInput, DictationRunResult } from '../shared/dictation';
import type { ActiveProcessingPhase } from '../shared/overlay';
import type { ReturnBehavior } from '../shared/settings';
import { deliverCleanedText } from './delivery';
import { addHistoryEntry, safeListHistory } from './historyStore';
import { runTranscriptionAndCleanup } from './openaiPipeline';

export interface RunDictationContext {
  returnBehavior: ReturnBehavior;
  historyLimit: number;
  onPhase: (phase: ActiveProcessingPhase) => void;
}

export async function runDictation(
  input: DictationRunInput,
  context: RunDictationContext
): Promise<DictationRunResult> {
  context.onPhase('transcribing');
  const { cleanedText } = await runTranscriptionAndCleanup(input, {
    afterTranscribe: () => context.onPhase('cleaning')
  });

  context.onPhase('delivering');
  const delivery = await deliverCleanedText(cleanedText, context.returnBehavior);

  try {
    addHistoryEntry({
      cleanedText,
      returnBehavior: delivery.behavior,
      pasted: delivery.pasted,
      historyLimit: context.historyLimit
    });
  } catch (error) {
    console.warn('Unable to save dictation history.', error);
  }

  return {
    cleanedText,
    delivery,
    history: safeListHistory(context.historyLimit)
  };
}
