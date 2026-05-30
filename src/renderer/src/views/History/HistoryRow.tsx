import { useState } from 'react';
import type { DictationHistoryEntry } from '../../../../shared/history';
import './HistoryRow.css';

interface HistoryRowProps {
  entry: DictationHistoryEntry;
  onCopy: (text: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

export function HistoryRow({ entry, onCopy, onDelete }: HistoryRowProps) {
  const [expanded, setExpanded] = useState(false);
  const preview =
    entry.cleanedText.length > 180 ? `${entry.cleanedText.slice(0, 180).trim()}…` : entry.cleanedText;

  return (
    <li className="history-row">
      <div className="history-row__summary">
        <button
          type="button"
          className="history-row__main"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          <time className="history-row__date mono" dateTime={entry.createdAt}>
            {formatDate(entry.createdAt)}
          </time>
          <span className="history-row__preview">{preview}</span>
        </button>
        <span className="history-row__actions">
          <button type="button" className="ghost-button" onClick={() => void onCopy(entry.cleanedText)}>
            copy
          </button>
          <button
            type="button"
            className="ghost-button ghost-button--accent"
            onClick={() => void onDelete(entry.id)}
          >
            delete
          </button>
        </span>
      </div>

      <div className={`history-row__detail ${expanded ? 'history-row__detail--open' : ''}`}>
        <p className="history-row__full">{entry.cleanedText}</p>
      </div>
    </li>
  );
}
