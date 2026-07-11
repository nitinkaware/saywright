import { useEffect, useMemo, useState } from 'react';
import {
  CLEANUP_STYLES,
  CLEANUP_STYLE_LABELS,
  type CleanupStyle
} from '../../../../shared/dictation';
import type { OverlayState } from '../../../../shared/overlay';
import { SegmentedControl } from '../../components/SegmentedControl/SegmentedControl';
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
  const activeCleanupStyle: CleanupStyle = state.cleanupStyle ?? 'default';
  const isRecording = state.state === 'recording';

  useEffect(() => {
    return window.saywright.onOverlayState((nextState) => {
      setState(nextState);
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return;
      }

      if (presentation.canCancel) {
        window.saywright.cancelFromOverlay();
        return;
      }

      window.saywright.hideOverlay();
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

      {isRecording ? (
        <div className="overlay-card__style-picker">
          <SegmentedControl<CleanupStyle>
            value={activeCleanupStyle}
            options={CLEANUP_STYLES.map((style) => ({
              value: style,
              label: CLEANUP_STYLE_LABELS[style]
            }))}
            onChange={(cleanupStyle) => window.saywright.setCleanupStyleFromOverlay(cleanupStyle)}
          />
        </div>
      ) : null}

      {presentation.showSecondary ? (
        <div className="overlay-card__secondary">
          <div className="overlay-card__meta">
            {presentation.hint ? <span className="overlay-card__hint">{presentation.hint}</span> : null}
          </div>
          {presentation.canCancel ? (
            <button
              type="button"
              className="overlay-card__cancel ghost-button"
              onClick={() => window.saywright.cancelFromOverlay()}
            >
              Esc · cancel
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
