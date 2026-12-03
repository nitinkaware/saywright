export type RecorderState = 'idle' | 'starting' | 'recording' | 'processing' | 'done' | 'error';

export type ProcessingPhase = 'idle' | 'transcribing' | 'cleaning' | 'delivering';

/** Phases emitted during an in-flight dictation pipeline (never idle). */
export type ActiveProcessingPhase = Exclude<ProcessingPhase, 'idle'>;

export interface OverlayState {
  state: RecorderState;
  statusMessage: string;
}
