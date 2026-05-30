import { useMemo } from 'react';
import { useAppStore } from '../../state/appStore';
import './ResultCanvas.css';

interface ResultCanvasProps {
  onCopy: () => void;
}

export function ResultCanvas({ onCopy }: ResultCanvasProps) {
  const cleanedText = useAppStore((s) => s.cleanedText);
  const revealKey = useAppStore((s) => s.revealKey);
  const recorderState = useAppStore((s) => s.recorderState);

  const lines = useMemo(() => {
    const trimmed = cleanedText.trim();

    if (!trimmed) {
      return [];
    }

    return trimmed.split('\n');
  }, [cleanedText]);

  const hasText = lines.length > 0;
  const isActiveSession = recorderState === 'recording' || recorderState === 'processing';
  const canShowResult = hasText && !isActiveSession;

  if (!canShowResult) {
    if (recorderState === 'processing') {
      return null;
    }

    return (
      <section className="result-canvas result-canvas--idle" aria-label="Dictation result">
        <p className="result-canvas__empty">speak.</p>
      </section>
    );
  }

  const showReveal = recorderState === 'done';

  return (
    <section className="result-canvas result-canvas--ready" aria-label="Cleaned text">
      <header className="result-canvas__header">
        <h2 className="result-canvas__title mono-micro">cleaned</h2>
        <button type="button" className="ghost-button" onClick={() => void onCopy()}>
          copy
        </button>
      </header>

      <div className="result-canvas__body" key={revealKey}>
        {lines.map((line, index) => (
          <p
            key={`${revealKey}-${index}`}
            className={showReveal ? 'result-canvas__line result-canvas__line--reveal' : 'result-canvas__line'}
            style={showReveal ? { animationDelay: `${index * 40}ms` } : undefined}
          >
            {line || '\u00a0'}
          </p>
        ))}
      </div>
    </section>
  );
}
