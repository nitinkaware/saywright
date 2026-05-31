import type { DictationHistoryEntry } from './history';
import type { ActiveProcessingPhase } from './overlay';
import type { DeliveryResult } from './settings';
import type { MonthlyBudgetStatus } from './budget';
import type { UsageSummary } from './usage';

export interface DictationRunInput {
  apiKey?: string;
  audioBuffer: ArrayBuffer;
  audioDurationMs: number;
  mimeType: string;
  transcriptionModel: string;
  cleanupModel: string;
}

export interface DictationRunResult {
  cleanedText: string;
  delivery: DeliveryResult;
  history: DictationHistoryEntry[];
  usageSummary: UsageSummary;
  budgetStatus: MonthlyBudgetStatus;
}

export type DictationPhase = ActiveProcessingPhase;
