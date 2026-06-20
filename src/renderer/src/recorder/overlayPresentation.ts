import type { OverlayState, RecorderState } from '../../../shared/overlay';
import { processingPresentation } from './processingPresentation';

const STATE_LABELS: Record<RecorderState, string> = {
  idle: 'Idle',
  recording: 'Recording',
  processing: 'Processing',
  done: 'Done',
  error: 'Needs attention'
};

export interface OverlayPresentation {
  label: string;
  message: string;
  canCancel: boolean;
  trackLabel: string;
  overlayPhaseClass: string;
}

export function presentOverlay(state: OverlayState): OverlayPresentation {
  const processingPhase = state.state === 'processing' ? state.processingPhase : 'idle';
  const presentation = processingPresentation(processingPhase, state.statusMessage);

  return {
    label: STATE_LABELS[state.state],
    message: overlayMessage(state.state, state.statusMessage, presentation.overlayMessage),
    canCancel: state.state === 'recording',
    trackLabel: presentation.trackLabel,
    overlayPhaseClass: presentation.overlayPhaseClass
  };
}

function overlayMessage(
  recorderState: RecorderState,
  statusMessage: string,
  processingOverlayMessage: string
): string {
  if (recorderState === 'processing') {
    return processingOverlayMessage;
  }

  if (recorderState === 'recording') {
    return statusMessage || 'speak now';
  }

  return statusMessage;
}
