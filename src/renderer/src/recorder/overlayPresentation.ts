import { CLEANUP_STYLE_LABELS } from '../../../shared/dictation';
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
  hint: string;
  styleLabel: string | null;
  canCancel: boolean;
  trackLabel: string;
  overlayPhaseClass: string;
  showSecondary: boolean;
}

export function presentOverlay(state: OverlayState): OverlayPresentation {
  const processingPhase = state.state === 'processing' ? state.processingPhase : 'idle';
  const presentation = processingPresentation(processingPhase, state.statusMessage);
  const hint = overlayHint(state.state, state.statusMessage, presentation.overlayMessage);
  const styleLabel =
    state.cleanupStyle && state.cleanupStyle !== 'default'
      ? CLEANUP_STYLE_LABELS[state.cleanupStyle]
      : null;
  const canCancel = state.state === 'recording';

  return {
    label: STATE_LABELS[state.state],
    hint,
    styleLabel,
    canCancel,
    trackLabel: presentation.trackLabel,
    overlayPhaseClass: presentation.overlayPhaseClass,
    showSecondary: canCancel || Boolean(styleLabel) || Boolean(hint)
  };
}

function overlayHint(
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
