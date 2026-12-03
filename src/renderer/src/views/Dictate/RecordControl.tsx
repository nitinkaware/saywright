import clsx from 'clsx';
import { CircleAlert, Mic, Square } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Keycap } from '../../components/Keycap/Keycap';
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
  const shortcut = useAppStore((s) => s.settings.dictationShortcut);
  const returnBehavior = useAppStore((s) => s.settings.returnBehavior);
  const shortcutRegistered = useAppStore((s) => s.dictationShortcutRegistered);
  const message = useAppStore((s) => s.message);
  const hasResult = useAppStore((s) => Boolean(s.cleanedText));

  const isRecording = recorderState === 'recording';
  const isStarting = recorderState === 'starting';
  const isProcessing = recorderState === 'processing';
  const hasError = recorderState === 'error';
  const Icon = isRecording ? Square : Mic;
  const startHint = shortcutRegistered
    ? <>Press <Keycap shortcut={shortcut} /> or click to start</>
    : 'Click to start recording';

  return (
    <div className="record-control">
      <button
        type="button"
        className={clsx('record-control__button',
          isRecording && 'record-control__button--recording',
          isProcessing && 'record-control__button--processing')}
        aria-label={isRecording ? 'Stop recording' : isStarting ? 'Cancel recording' : isProcessing ? 'Processing recording' : 'Start recording'}
        disabled={isProcessing}
        onClick={onToggle}
      >
        {isProcessing
          ? <span className="record-control__spinner" aria-hidden="true" />
          : <Icon size={30} strokeWidth={1.8} fill={isRecording ? 'currentColor' : 'none'} aria-hidden="true" />}
      </button>

      {isRecording ? (
        <>
          <span className="record-control__timer mono">
            {timer}
          </span>
          <Button size="small" onClick={onCancel}>Cancel</Button>
        </>
      ) : !isStarting && !isProcessing && (
        recorderState === 'idle' && !hasResult
          ? <EmptyState title="Ready when you are">{startHint}</EmptyState>
          : <div className="text-footnote">{startHint}</div>
      )}

      <p className="text-footnote record-control__meta">
        {returnBehavior === 'autoPaste' ? 'Pastes automatically' : 'Copies to clipboard'}
        {lastRecordingDuration !== '00:00' && (
          <> · Last recording <span className="mono">{lastRecordingDuration}</span></>
        )}
      </p>

      {hasError ? (
        <p className="record-control__error" role="alert">
          <CircleAlert size={16} aria-hidden="true" /> {message}
        </p>
      ) : !isRecording && !isProcessing && message && (
        <p className="text-footnote record-control__message" role="status">{message}</p>
      )}
    </div>
  );
}
