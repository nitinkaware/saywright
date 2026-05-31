import type { ReturnBehavior } from './settings';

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
  returnBehavior: ReturnBehavior;
  rawText: string | null;
  failureStage: DictationFailureStage | null;
  failureMessage: string | null;
  retryCount: number;
  lastRetryAt: string | null;
}
