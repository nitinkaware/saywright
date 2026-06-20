import type { ReturnBehavior } from './settings';
import type { CleanupStyle } from './dictation';

export type DictationRecoveryStatus = 'recorded' | 'transcribing' | 'cleaning' | 'failed';

export type DictationFailureStage =
  | 'audioSave'
  | 'transcription'
  | 'cleanup'
  | 'delivery'
  | 'history'
  | 'unknown';

export interface DictationRecoveryRun {
  id: string;
  status: DictationRecoveryStatus;
  createdAt: string;
  updatedAt: string;
  mimeType: string;
  audioDurationMs: number;
  audioSizeBytes: number | null;
  transcriptionModel: string;
  cleanupModel: string;
  cleanupStyle: CleanupStyle;
  returnBehavior: ReturnBehavior;
  rawText: string | null;
  failureStage: DictationFailureStage | null;
  failureMessage: string | null;
  retryCount: number;
  lastRetryAt: string | null;
}
