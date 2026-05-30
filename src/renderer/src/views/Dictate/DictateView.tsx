import type { RecorderControls } from '../../hooks/useRecorder';
import { ProcessingTrack } from './ProcessingTrack';
import { RecordControl } from './RecordControl';
import { ResultCanvas } from './ResultCanvas';
import './DictateView.css';

export function DictateView({ recorder }: { recorder: RecorderControls }) {
  const { toggleRecording, cancelRecording, copyCleanedText } = recorder;

  return (
    <div className="view-panel dictate-view">
      <div className="dictate-view__grid">
        <RecordControl onToggle={() => void toggleRecording()} onCancel={cancelRecording} />
        <div className="dictate-view__canvas">
          <ProcessingTrack />
          <ResultCanvas onCopy={() => void copyCleanedText()} />
        </div>
      </div>
    </div>
  );
}
