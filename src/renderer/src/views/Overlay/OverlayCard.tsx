import { useEffect, useMemo, useState } from 'react';
import type { OverlayState } from '../../../../shared/overlay';
import { presentOverlay } from '../../recorder/overlayPresentation';
import './OverlayCard.css';

const INITIAL_OVERLAY_STATE: OverlayState = {
  state: 'idle',
  processingPhase: 'idle',
  timer: '00:00',
  statusMessage: 'Ready'
};

export function OverlayCard() {
  const [state, setState] = useState<OverlayState>(INITIAL_OVERLAY_STATE);
  const presentation = useMemo(() => presentOverlay(state), [state]);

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

      if (presentation.canCancel) {
        window.wisper.cancelFromOverlay();
        return;
      }

      window.wisper.hideOverlay();
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [presentation.canCancel]);

  return (
    <section
      className={`overlay-card ${presentation.overlayPhaseClass}`}
      data-state={state.state}
    >
      {state.state === 'processing' ? (
        <div className="overlay-card__track" aria-hidden>
          <div className="overlay-card__track-line" />
          <p className="overlay-card__track-label mono-micro">{presentation.trackLabel}</p>
        </div>
      ) : null}

      <div className="overlay-card__row">
        <span className="overlay-card__dot" aria-hidden />
        <div className="overlay-card__copy">
          <strong className="mono">{presentation.label}</strong>
          <span>{presentation.message}</span>
        </div>
        <span className="overlay-card__timer mono" aria-live="polite">
          {state.timer}
        </span>
        {presentation.canCancel ? (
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
