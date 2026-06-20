import { useEffect, useMemo, useState } from 'react';
import type { OverlayState } from '../../../../shared/overlay';
import { presentOverlay } from '../../recorder/overlayPresentation';
import './OverlayCard.css';

const INITIAL_OVERLAY_STATE: OverlayState = {
  state: 'idle',
  processingPhase: 'idle',
  timer: '00:00',
  statusMessage: 'Ready',
  cleanupStyle: null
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

      <div className="overlay-card__primary">
        <div className="overlay-card__status">
          <span className="overlay-card__dot" aria-hidden />
          <strong className="mono">{presentation.label}</strong>
        </div>
        <span className="overlay-card__timer mono" aria-live="polite">
          {state.timer}
        </span>
      </div>

      {presentation.showSecondary ? (
        <div className="overlay-card__secondary">
          <div className="overlay-card__meta">
            {presentation.styleLabel ? (
              <span className="overlay-card__style-pill mono-micro">{presentation.styleLabel}</span>
            ) : null}
            {presentation.hint ? <span className="overlay-card__hint">{presentation.hint}</span> : null}
          </div>
          {presentation.canCancel ? (
            <button
              type="button"
              className="overlay-card__cancel ghost-button"
              onClick={() => window.wisper.cancelFromOverlay()}
            >
              Esc · cancel
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
