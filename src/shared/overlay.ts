export type RecorderState = 'idle' | 'recording' | 'processing' | 'done' | 'error';

export interface OverlayState {
  state: RecorderState;
  label: string;
  message: string;
  timer: string;
  canCancel: boolean;
}
