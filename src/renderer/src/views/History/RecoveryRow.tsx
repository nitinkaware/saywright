import type { DictationRecoveryRun } from '../../../../shared/recovery';
import { formatAudioDuration, formatShortDate } from '../../../../shared/format';
import './RecoveryRow.css';

interface RecoveryRowProps {
  run: DictationRecoveryRun;
  onRetry: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onCopyRaw: (text: string) => Promise<void>;
  busy: boolean;
}

export function RecoveryRow({ run, onRetry, onDelete, onCopyRaw, busy }: RecoveryRowProps) {
  const canRetry = run.failureStage !== 'audioSave' || Boolean(run.rawText);
  const detail = [
    friendlyFailureTitle(run),
    formatAudioDuration(run.audioDurationMs),
    run.retryCount > 0 ? `${run.retryCount} retries` : null
  ].filter(Boolean).join(' · ');
  const message = friendlyFailureMessage(run);

  return (
    <li className="recovery-row">
      <div className="recovery-row__main">
        <time className="recovery-row__date mono" dateTime={run.createdAt}>
          {formatShortDate(run.createdAt)}
        </time>
        <span className="recovery-row__body">
          <span className="recovery-row__detail mono-micro">{detail}</span>
          <span className="recovery-row__message">{message}</span>
        </span>
        <span className="recovery-row__actions">
          {canRetry ? (
            <button
              type="button"
              className="ghost-button"
              disabled={busy}
              onClick={() => void onRetry(run.id)}
            >
              {busy ? 'working' : 'retry'}
            </button>
          ) : null}
          {run.rawText ? (
            <button
              type="button"
              className="ghost-button"
              disabled={busy}
              onClick={() => void onCopyRaw(run.rawText || '')}
            >
              copy raw
            </button>
          ) : null}
          <button
            type="button"
            className="ghost-button ghost-button--accent"
            disabled={busy}
            onClick={() => void onDelete(run.id)}
          >
            delete
          </button>
        </span>
      </div>
    </li>
  );
}

function friendlyFailureTitle(run: DictationRecoveryRun): string {
  const stage = run.failureStage;
  if (stage === null) {
    return 'recording needs retry';
  }

  switch (stage) {
    case 'transcription':
      return 'transcription needs retry';
    case 'cleanup':
      return 'cleanup needs retry';
    case 'delivery':
      return 'delivery needs retry';
    case 'history':
      return 'history save needs retry';
    case 'audioSave':
      return 'audio recovery unavailable';
    case 'unknown':
      return 'recording needs retry';
    default:
      return assertNever(stage);
  }
}

function friendlyFailureMessage(run: DictationRecoveryRun): string {
  if (run.failureStage === 'audioSave' && !run.rawText) {
    return 'Saywright could not keep a recoverable audio copy for this failed recording.';
  }

  if (run.failureStage === 'history') {
    if (run.rawText) {
      return 'Cleaned text was delivered, but history save failed. Retry will clean the saved transcript again and copy to clipboard.';
    }

    return 'Cleaned text was generated, but Saywright could not save it to history. Retry will process the saved recording again.';
  }

  if (run.rawText) {
    return 'The transcript was saved. Retry will clean it without sending the audio again.';
  }

  if (run.failureStage === 'transcription') {
    return 'The audio was saved locally. Retry will send the saved recording for transcription again.';
  }

  return run.failureMessage || 'The recording was saved locally and can be retried.';
}

function assertNever(value: never): never {
  throw new Error(`Unhandled recovery failure stage: ${String(value)}`);
}
