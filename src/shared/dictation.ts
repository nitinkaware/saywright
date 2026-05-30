import type { DictationHistoryEntry } from './history';
import type { ActiveProcessingPhase } from './overlay';
import type { DeliveryResult } from './settings';

export interface DictationRunInput {
  apiKey?: string;
  audioBuffer: ArrayBuffer;
  mimeType: string;
  transcriptionModel: string;
  cleanupModel: string;
}

export interface DictationRunResult {
  cleanedText: string;
  delivery: DeliveryResult;
  history: DictationHistoryEntry[];
}

export type DictationPhase = ActiveProcessingPhase;
