import type { OverlayState, OverlayProcessingPhase, RecorderState } from '../../../shared/overlay';
import { labelForRecorderState } from './recorderLabels';
import { processingPresentation } from './processingPresentation';

export interface RecorderOverlayInput {
  recorderState: RecorderState;
  message: string;
  timer: string;
  processingPhase: OverlayProcessingPhase;
}

function overlayMessage(
  recorderState: RecorderState,
  message: string,
  processingPhase: OverlayProcessingPhase
): string {
  if (recorderState === 'processing') {
    return processingPresentation(processingPhase, message).overlayMessage;
  }

  if (recorderState === 'recording') {
    return 'speak now';
  }

  return message;
}

export function buildOverlayState(input: RecorderOverlayInput): OverlayState {
  const { recorderState, message, timer, processingPhase } = input;
  const presentation =
    recorderState === 'processing'
      ? processingPresentation(processingPhase, message)
      : processingPresentation('idle', message);

  return {
    state: recorderState,
    label: labelForRecorderState(recorderState),
    message: overlayMessage(recorderState, message, processingPhase),
    timer,
    canCancel: recorderState === 'recording',
    processingPhase: recorderState === 'processing' ? processingPhase : 'idle',
    trackLabel: presentation.trackLabel,
    overlayPhaseClass: presentation.overlayPhaseClass
  };
}
