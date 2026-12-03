import type { ActiveProcessingPhase, ProcessingPhase } from '../../../shared/overlay';

export interface ProcessingPresentation {
  trackPhaseClass: string;
  trackLabel: string;
  statusHint: string;
  storeMessage: string;
}

const PHASE_MESSAGES: Record<ActiveProcessingPhase, ProcessingPresentation> = {
  transcribing: {
    trackPhaseClass: 'processing-track--transcribing',
    trackLabel: 'transcribing → cleaning',
    statusHint: 'transcribing…',
    storeMessage: 'Transcribing audio...'
  },
  cleaning: {
    trackPhaseClass: 'processing-track--cleaning',
    trackLabel: 'transcribing → cleaning',
    statusHint: 'cleaning…',
    storeMessage: 'Cleaning up text...'
  },
  delivering: {
    trackPhaseClass: 'processing-track--ready',
    trackLabel: 'transcribing → cleaning → ready',
    statusHint: 'delivering…',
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
      trackLabel: '',
      statusHint: '',
      storeMessage: fallbackMessage
    };
  }

  return PHASE_MESSAGES[phase];
}

export function storeMessageForPhase(phase: ActiveProcessingPhase): string {
  return PHASE_MESSAGES[phase].storeMessage;
}
