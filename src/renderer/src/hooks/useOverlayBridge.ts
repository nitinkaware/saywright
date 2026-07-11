import { useEffect } from 'react';
import type { OverlayState } from '../../../shared/overlay';
import { useAppStore } from '../state/appStore';

export function useOverlayBridge(): void {
  const recorderState = useAppStore((s) => s.recorderState);
  const timer = useAppStore((s) => s.timer);
  const message = useAppStore((s) => s.message);
  const processingPhase = useAppStore((s) => s.processingPhase);
  const recordingCleanupStyle = useAppStore((s) => s.recordingCleanupStyle);

  useEffect(() => {
    const overlayState: OverlayState = {
      state: recorderState,
      processingPhase: recorderState === 'processing' ? processingPhase : 'idle',
      timer,
      statusMessage: message,
      cleanupStyle: recordingCleanupStyle
    };

    window.saywright.updateOverlay(overlayState);
  }, [recorderState, timer, message, processingPhase, recordingCleanupStyle]);
}
