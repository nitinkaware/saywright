import type { RecorderState } from '../../../shared/overlay';

const LABELS: Record<RecorderState, string> = {
  idle: 'Idle',
  recording: 'Recording',
  processing: 'Processing',
  done: 'Done',
  error: 'Needs attention'
};

export function labelForRecorderState(state: RecorderState): string {
  return LABELS[state];
}
