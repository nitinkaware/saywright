import { useEffect } from 'react';
import type { OverlayState } from '../../../shared/overlay';
import { useAppStore } from '../state/appStore';

export function useOverlayBridge(): void {
  const recorderState = useAppStore((s) => s.recorderState);
  const statusMessage = useAppStore((s) => s.recorderState === 'error' ? s.message : '');

  useEffect(() => {
    const overlayState: OverlayState = {
      state: recorderState,
      statusMessage
    };

    window.saywright.updateOverlay(overlayState);
  }, [recorderState, statusMessage]);
}
