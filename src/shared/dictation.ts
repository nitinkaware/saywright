import type { DictationHistoryEntry } from './history';
import type { ActiveProcessingPhase } from './overlay';
import type { DeliveryResult } from './settings';
import type { MonthlyBudgetStatus } from './budget';
import type { UsageSummary } from './usage';
import type { DictationRecoveryRun } from './recovery';

export interface DictationRunInput {
  apiKey?: string;
  audioBuffer: ArrayBuffer;
  audioDurationMs: number;
  mimeType: string;
  transcriptionModel: string;
  cleanupModel: string;
}

export type DictationCompletionWarning = 'historySaveFailed';

export interface DictationRunResult {
  cleanedText: string;
  delivery: DeliveryResult;
  history: DictationHistoryEntry[];
  recoveryRuns: DictationRecoveryRun[];
  usageSummary: UsageSummary;
  budgetStatus: MonthlyBudgetStatus;
  warnings: DictationCompletionWarning[];
}

export type DictationPhase = ActiveProcessingPhase;

export function formatDictationCompletionMessage(
  result: Pick<DictationRunResult, 'delivery' | 'budgetStatus' | 'warnings'>,
  options?: { recovered?: boolean }
): string {
  const base = result.budgetStatus.message || result.delivery.message;

  if (result.warnings.includes('historySaveFailed')) {
    return `${base} History save failed — retry from History when ready.`;
  }

  if (options?.recovered) {
    return result.budgetStatus.message || `Recovered recording. ${result.delivery.message}`;
  }

  return base;
}
