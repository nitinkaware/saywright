import { useEffect } from 'react';
import { useAppStore } from '../state/appStore';

export function useOverlayBridge(): void {
  useEffect(() => {
    const publishOverlay = ({ recorderState, message }: ReturnType<typeof useAppStore.getState>): void => {
      window.saywright.updateOverlay({ state: recorderState, statusMessage: recorderState === 'error' ? message : '' });
    };

    publishOverlay(useAppStore.getState());
    return useAppStore.subscribe((next, previous) => {
      if (next.recorderState !== previous.recorderState ||
          (next.recorderState === 'error' && next.message !== previous.message)) {
        publishOverlay(next);
      }
    });
  }, []);
}
