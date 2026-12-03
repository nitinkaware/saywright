import { ViewHeader } from '../../app/ViewHeader';
import type { RecorderControls } from '../../hooks/useRecorder';
import { ProcessingTrack } from './ProcessingTrack';
import { RecordControl } from './RecordControl';
import { ResultCanvas } from './ResultCanvas';
import './DictateView.css';

export function DictateView({ recorder }: { recorder: RecorderControls }) {
  const { toggleRecording, cancelRecording, copyCleanedText } = recorder;

  return (
    <>
      <ViewHeader title="Dictate" />
      <div className="view-panel dictate-view">
        <div className="dictate-view__column">
          <RecordControl onToggle={() => void toggleRecording()} onCancel={cancelRecording} />
          <ProcessingTrack />
          <ResultCanvas onCopy={copyCleanedText} />
        </div>
      </div>
    </>
  );
}
