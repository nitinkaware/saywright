import { useEffect } from 'react';
import { buildOverlayState } from '../recorder/buildOverlayState';
import { useAppStore } from '../state/appStore';

export function useOverlayBridge(): void {
  const recorderState = useAppStore((s) => s.recorderState);
  const timer = useAppStore((s) => s.timer);
  const message = useAppStore((s) => s.message);
  const processingPhase = useAppStore((s) => s.processingPhase);

  useEffect(() => {
    window.wisper.updateOverlay(
      buildOverlayState({
        recorderState,
        message,
        timer,
        processingPhase
      })
    );
  }, [recorderState, timer, message, processingPhase]);
}
