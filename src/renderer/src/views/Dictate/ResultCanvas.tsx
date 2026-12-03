import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { useAppStore } from '../../state/appStore';
import './ResultCanvas.css';

export function ResultCanvas({ onCopy }: { onCopy: () => Promise<void> }) {
  const cleanedText = useAppStore((s) => s.cleanedText);
  const revealKey = useAppStore((s) => s.revealKey);
  const recorderState = useAppStore((s) => s.recorderState);

  if (!cleanedText.trim() || recorderState === 'starting' || recorderState === 'recording' || recorderState === 'processing') return null;

  const showReveal = recorderState === 'done';

  return (
    <section className="result-canvas" aria-labelledby="result-title">
      <header className="result-canvas__header">
        <h2 id="result-title">Cleaned text</h2>
        <CopyResult key={revealKey} onCopy={onCopy} />
      </header>

      <div className="result-canvas__body selectable" key={revealKey}>
        {cleanedText.trim().split('\n').map((line, index) => (
          <p
            key={index}
            className={showReveal ? 'result-canvas__line result-canvas__line--reveal' : 'result-canvas__line'}
            style={showReveal ? { animationDelay: `${Math.min(index * 40, 200)}ms` } : undefined}
          >
            {line || '\u00a0'}
          </p>
        ))}
      </div>
    </section>
  );
}

function CopyResult({ onCopy }: { onCopy: () => Promise<void> }) {
  const [feedback, setFeedback] = useState('');
  const timeout = useRef<number>(undefined);

  useEffect(() => () => window.clearTimeout(timeout.current), []);

  async function copy(): Promise<void> {
    window.clearTimeout(timeout.current);
    try {
      await onCopy();
      setFeedback('Copied');
    } catch {
      setFeedback('Copy failed');
    }
    timeout.current = window.setTimeout(() => setFeedback(''), 1500);
  }

  return (
    <Button variant="plain" size="small" icon={feedback === 'Copied' ? Check : Copy} onClick={() => void copy()}>
      <span aria-live="polite">{feedback || 'Copy'}</span>
    </Button>
  );
}
