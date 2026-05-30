import type { ActiveProcessingPhase, ProcessingPhase } from '../../../shared/overlay';

export interface ProcessingPresentation {
  trackPhaseClass: string;
  overlayPhaseClass: string;
  trackLabel: string;
  statusHint: string;
  overlayMessage: string;
  storeMessage: string;
}

const PHASE_MESSAGES: Record<ActiveProcessingPhase, ProcessingPresentation> = {
  transcribing: {
    trackPhaseClass: 'processing-track--transcribing',
    overlayPhaseClass: 'overlay-card--transcribing',
    trackLabel: 'transcribing → cleaning',
    statusHint: 'transcribing…',
    overlayMessage: 'Transcribing...',
    storeMessage: 'Transcribing audio...'
  },
  cleaning: {
    trackPhaseClass: 'processing-track--cleaning',
    overlayPhaseClass: 'overlay-card--cleaning',
    trackLabel: 'transcribing → cleaning',
    statusHint: 'cleaning…',
    overlayMessage: 'Cleaning up...',
    storeMessage: 'Cleaning up text...'
  },
  delivering: {
    trackPhaseClass: 'processing-track--ready',
    overlayPhaseClass: 'overlay-card--ready',
    trackLabel: 'transcribing → cleaning → ready',
    statusHint: 'delivering…',
    overlayMessage: 'Delivering...',
    storeMessage: 'Delivering cleaned text...'
  }
};

export function processingPresentation(
  phase: ProcessingPhase,
  fallbackMessage: string
): ProcessingPresentation {
  if (phase === 'idle') {
    return {
      trackPhaseClass: '',
      overlayPhaseClass: '',
      trackLabel: '',
      statusHint: '',
      overlayMessage: fallbackMessage,
      storeMessage: fallbackMessage
    };
  }

  return PHASE_MESSAGES[phase];
}

export function storeMessageForPhase(phase: ActiveProcessingPhase): string {
  return PHASE_MESSAGES[phase].storeMessage;
}
