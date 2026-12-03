import { useEffect, useRef, useState } from 'react';
import type { OverlayState } from '../../../../shared/overlay';
import './OverlayCard.css';

const INITIAL_STATE: OverlayState = { state: 'idle', statusMessage: '' };
const START_CUE_URL = new URL('./recording-start.wav', import.meta.url).href;
const BAR_WEIGHTS = [0.38, 0.56, 0.73, 0.9, 1, 0.9, 0.73, 0.56, 0.38];

export function OverlayCard() {
  const [state, setState] = useState(INITIAL_STATE);
  useEffect(() => {
    const cue = new Audio(START_CUE_URL);
    let previousState = INITIAL_STATE.state;
    const unsubscribe = window.saywright.onOverlayState((next) => {
      if (next.state === 'recording' && previousState !== 'recording') {
        cue.currentTime = 0;
        void cue.play().catch(() => {});
      }
      previousState = next.state;
      setState(next);
    });
    return () => {
      unsubscribe();
      cue.pause();
    };
  }, []);

  if (state.state === 'idle' || state.state === 'done') return null;

  return (
    <section className="recording-pill" data-state={state.state} aria-label="Saywright dictation">
      {state.state === 'starting' || state.state === 'recording' ? (
        <>
          <button type="button" className="recording-pill__control recording-pill__cancel"
            aria-label="Cancel recording" title="Cancel recording" onClick={window.saywright.cancelFromOverlay}>
            <span aria-hidden="true">×</span>
          </button>
          {state.state === 'recording' ? (
            <>
              <RecordingWaveform />
              <button type="button" className="recording-pill__control recording-pill__stop"
                aria-label="Stop recording" title="Stop recording" onClick={window.saywright.stopFromOverlay}>
                <span aria-hidden="true" />
              </button>
            </>
          ) : (
            <span className="recording-pill__starting" role="status">Starting…</span>
          )}
        </>
      ) : state.state === 'processing' ? (
        <div className="recording-pill__processing" role="img" aria-label="Processing dictation">
          {Array.from({ length: 7 }, (_, index) => (
            <span key={index} aria-hidden="true" style={{ animationDelay: `${(index - 6) * 95}ms` }} />
          ))}
        </div>
      ) : (
        <div className="recording-pill__status" role="status" title={state.statusMessage}>
          <span className="recording-pill__status-icon" aria-hidden="true">!</span>
          <span>Couldn’t finish</span>
        </div>
      )}
    </section>
  );
}

function RecordingWaveform() {
  const waveformRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const waveform = waveformRef.current;
    if (!waveform) return;
    const bars = Array.from(waveform.children) as HTMLElement[];
    const recent = new Float32Array(5);
    let envelope = 0;

    return window.saywright.onOverlayLevel((level) => {
      envelope += (level - envelope) * (level > envelope ? 0.72 : 0.36);
      recent.copyWithin(1, 0, -1);
      recent[0] = envelope;
      waveform.style.setProperty('--voice-level', envelope.toFixed(3));
      bars.forEach((bar, index) => {
        const amplitude = recent[Math.abs(4 - index)] * BAR_WEIGHTS[index];
        bar.style.setProperty('--bar-level', amplitude.toFixed(3));
      });
    });
  }, []);

  return (
    <div className="recording-pill__waveform" ref={waveformRef} role="img" aria-label="Recording">
      {BAR_WEIGHTS.map((_, index) => <span key={index} aria-hidden="true" />)}
    </div>
  );
}
