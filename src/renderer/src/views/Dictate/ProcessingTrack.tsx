import { processingPresentation } from '../../recorder/processingPresentation';
import { useAppStore } from '../../state/appStore';
import './ProcessingTrack.css';

export function ProcessingTrack() {
  const recorderState = useAppStore((s) => s.recorderState);
  const processingPhase = useAppStore((s) => s.processingPhase);
  const message = useAppStore((s) => s.message);

  if (recorderState !== 'processing') {
    return null;
  }

  const presentation = processingPresentation(processingPhase, message);

  return (
    <div className={`processing-track ${presentation.trackPhaseClass}`} aria-hidden>
      <div className="processing-track__line" />
      <p className="processing-track__label mono-micro">{presentation.trackLabel}</p>
    </div>
  );
}
