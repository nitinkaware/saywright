export type RecorderState = 'idle' | 'recording' | 'processing' | 'done' | 'error';

export type OverlayProcessingPhase = 'idle' | 'transcribing' | 'cleaning' | 'ready';

export interface OverlayState {
  state: RecorderState;
  label: string;
  message: string;
  timer: string;
  canCancel: boolean;
  processingPhase: OverlayProcessingPhase;
  trackLabel: string;
  overlayPhaseClass: string;
}
