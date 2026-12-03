import type { ActiveProcessingPhase } from '../../../shared/overlay';

const PHASE_MESSAGES = {
  transcribing: { trackLabel: 'Transcribing', statusHint: 'Transcribing audio…' },
  cleaning: { trackLabel: 'Cleaning up', statusHint: 'Cleaning up text…' },
  delivering: { trackLabel: 'Ready', statusHint: 'Delivering cleaned text…' }
} satisfies Record<ActiveProcessingPhase, { trackLabel: string; statusHint: string }>;

export const PROCESSING_STEPS = ['transcribing', 'cleaning', 'delivering'] as const;

export function processingPresentation(phase: ActiveProcessingPhase) {
  return PHASE_MESSAGES[phase];
}

export function storeMessageForPhase(phase: ActiveProcessingPhase): string {
  return processingPresentation(phase).statusHint;
}
