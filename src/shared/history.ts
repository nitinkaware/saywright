import type { ReturnBehavior } from './settings';

export interface DictationHistoryEntry {
  id: number;
  cleanedText: string;
  createdAt: string;
  returnBehavior: ReturnBehavior;
  pasted: boolean;
}
