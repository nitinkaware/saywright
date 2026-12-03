import { Check, Circle, LoaderCircle } from 'lucide-react';
import { PROCESSING_STEPS, processingPresentation } from '../../recorder/processingPresentation';
import { useAppStore } from '../../state/appStore';
import './ProcessingTrack.css';

export function ProcessingTrack() {
  const recorderState = useAppStore((s) => s.recorderState);
  const processingPhase = useAppStore((s) => s.processingPhase);

  if (recorderState !== 'processing' || processingPhase === 'idle') return null;

  const current = PROCESSING_STEPS.indexOf(processingPhase);

  return (
    <div className="processing-track">
      <p className="processing-track__status" role="status">
        {processingPresentation(processingPhase).statusHint}
      </p>
      <ol className="processing-track__steps" aria-hidden="true">
        {PROCESSING_STEPS.map((phase, index) => {
          const state = index === current ? 'active' : index < current ? 'done' : 'pending';
          const Icon = state === 'active' ? LoaderCircle : state === 'done' ? Check : Circle;
          return (
            <li key={phase} className={`processing-track__step processing-track__step--${state}`}>
              <Icon size={14} strokeWidth={1.75} />
              {processingPresentation(phase).trackLabel}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
