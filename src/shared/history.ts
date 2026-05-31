import type { ReturnBehavior } from './settings';
import type { UsageEstimate } from './usage';

export interface DictationHistoryEntry extends UsageEstimate {
  id: number;
  cleanedText: string;
  createdAt: string;
  returnBehavior: ReturnBehavior;
  pasted: boolean;
}
