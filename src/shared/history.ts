import type { ReturnBehavior } from './settings';
import type { UsageEstimate } from './usage';
import type { CleanupStyle } from './dictation';

export interface DictationHistoryEntry extends UsageEstimate {
  id: number;
  cleanedText: string;
  createdAt: string;
  cleanupStyle: CleanupStyle;
  returnBehavior: ReturnBehavior;
  pasted: boolean;
}
