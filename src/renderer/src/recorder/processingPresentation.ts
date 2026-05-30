import type { OverlayProcessingPhase } from '../../../shared/overlay';

export interface ProcessingPresentation {
  trackPhaseClass: string;
  overlayPhaseClass: string;
  trackLabel: string;
  statusHint: string;
  overlayMessage: string;
}

export function processingPresentation(
  phase: OverlayProcessingPhase,
  fallbackMessage: string
): ProcessingPresentation {
  switch (phase) {
    case 'cleaning':
      return {
        trackPhaseClass: 'processing-track--cleaning',
        overlayPhaseClass: 'overlay-card--cleaning',
        trackLabel: 'transcribing → cleaning',
        statusHint: 'cleaning…',
        overlayMessage: 'Cleaning up...'
      };
    case 'ready':
      return {
        trackPhaseClass: 'processing-track--ready',
        overlayPhaseClass: 'overlay-card--ready',
        trackLabel: 'transcribing → cleaning → ready',
        statusHint: 'ready',
        overlayMessage: 'Ready'
      };
    case 'transcribing':
      return {
        trackPhaseClass: 'processing-track--transcribing',
        overlayPhaseClass: 'overlay-card--transcribing',
        trackLabel: 'transcribing → cleaning',
        statusHint: 'transcribing…',
        overlayMessage: 'Transcribing...'
      };
    case 'idle':
      return {
        trackPhaseClass: '',
        overlayPhaseClass: '',
        trackLabel: '',
        statusHint: '',
        overlayMessage: fallbackMessage
      };
  }
}
