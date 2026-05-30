import { useEffect, useState } from 'react';
import type { OverlayState } from '../../../../shared/overlay';
import './OverlayCard.css';

const INITIAL_OVERLAY_STATE: OverlayState = {
  state: 'idle',
  label: 'Idle',
  message: 'Ready',
  timer: '00:00',
  canCancel: false,
  processingPhase: 'idle',
  trackLabel: '',
  overlayPhaseClass: ''
};

export function OverlayCard() {
  const [state, setState] = useState<OverlayState>(INITIAL_OVERLAY_STATE);

  useEffect(() => {
    return window.wisper.onOverlayState((nextState) => {
      setState(nextState);
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return;
      }

      if (state.canCancel) {
        window.wisper.cancelFromOverlay();
        return;
      }

      window.wisper.hideOverlay();
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [state.canCancel]);

  return (
    <section
      className={`overlay-card ${state.overlayPhaseClass}`}
      data-state={state.state}
    >
      {state.state === 'processing' ? (
        <div className="overlay-card__track" aria-hidden>
          <div className="overlay-card__track-line" />
          <p className="overlay-card__track-label mono-micro">{state.trackLabel}</p>
        </div>
      ) : null}

      <div className="overlay-card__row">
        <span className="overlay-card__dot" aria-hidden />
        <div className="overlay-card__copy">
          <strong className="mono">{state.label}</strong>
          <span>{state.message}</span>
        </div>
        <span className="overlay-card__timer mono" aria-live="polite">
          {state.timer}
        </span>
        {state.canCancel ? (
          <button
            type="button"
            className="overlay-card__cancel ghost-button"
            onClick={() => window.wisper.cancelFromOverlay()}
          >
            cancel
          </button>
        ) : null}
      </div>
    </section>
  );
}
