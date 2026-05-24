import type { DeliveryResult, ReturnBehavior } from './settings';

export interface DictationHistoryEntry {
  id: number;
  cleanedText: string;
  createdAt: string;
  returnBehavior: ReturnBehavior;
  pasted: boolean;
}

export interface DictationCompletionResult {
  delivery: DeliveryResult;
  history: DictationHistoryEntry[];
}
