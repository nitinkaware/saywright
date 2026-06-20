import clsx from 'clsx';
import { formatShortcutForDisplay } from '../../utils/shortcutDisplay';
import { useAppStore } from '../../state/appStore';
import './RecordControl.css';

interface RecordControlProps {
  onToggle: () => void;
  onCancel: () => void;
}

export function RecordControl({ onToggle, onCancel }: RecordControlProps) {
  const recorderState = useAppStore((s) => s.recorderState);
  const timer = useAppStore((s) => s.timer);
  const lastRecordingDuration = useAppStore((s) => s.lastRecordingDuration);
  const settings = useAppStore((s) => s.settings);
  const cleanupShortcutRegistered = useAppStore((s) => s.cleanupShortcutRegistered);
  const message = useAppStore((s) => s.message);

  const isRecording = recorderState === 'recording';
  const isProcessing = recorderState === 'processing';
  const shortcut = cleanupShortcutRegistered.default
    ? formatShortcutForDisplay(settings.cleanupShortcuts.default, window.wisper.platform)
    : 'unavailable';
  const returnLabel = settings.returnBehavior === 'autoPaste' ? 'auto-paste' : 'copy';

  return (
    <div className="record-control">
      <button
        type="button"
        className={clsx('record-control__button', isRecording && 'record-control__button--recording')}
        aria-label={isRecording ? 'Stop recording' : 'Start recording'}
        disabled={isProcessing}
        onClick={() => void onToggle()}
      >
        <span className="record-control__dot" aria-hidden />
      </button>

      {isRecording ? (
        <p className="record-control__timer mono" aria-live="polite">
          {timer}
        </p>
      ) : null}

      <dl className="record-control__meta mono">
        <div>
          <dt>shortcut</dt>
          <dd>{shortcut}</dd>
        </div>
        <div>
          <dt>return</dt>
          <dd>{returnLabel}</dd>
        </div>
        <div>
          <dt>last</dt>
          <dd>{lastRecordingDuration}</dd>
        </div>
      </dl>

      {isRecording ? (
        <button type="button" className="ghost-button record-control__cancel" onClick={onCancel}>
          cancel
        </button>
      ) : null}

      <p className="record-control__message">{message}</p>
    </div>
  );
}
