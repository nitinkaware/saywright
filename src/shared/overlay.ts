import type { CleanupStyle } from './dictation';

export type RecorderState = 'idle' | 'recording' | 'processing' | 'done' | 'error';

export type ProcessingPhase = 'idle' | 'transcribing' | 'cleaning' | 'delivering';

/** Phases emitted during an in-flight dictation pipeline (never idle). */
export type ActiveProcessingPhase = Exclude<ProcessingPhase, 'idle'>;

export interface OverlayState {
  state: RecorderState;
  processingPhase: ProcessingPhase;
  timer: string;
  statusMessage: string;
  cleanupStyle: CleanupStyle | null;
}
