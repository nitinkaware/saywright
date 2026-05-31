import { useState } from 'react';
import type { DictationHistoryEntry } from '../../../../shared/history';
import { formatShortDate, formatUsd } from '../../../../shared/format';
import './HistoryRow.css';

interface HistoryRowProps {
  entry: DictationHistoryEntry;
  onCopy: (text: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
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
            {formatShortDate(entry.createdAt)}
          </time>
          <span className="history-row__preview">{preview}</span>
          <span className="history-row__cost mono-micro">
            {formatUsd(entry.estimatedTotalCostUsd, {
              unavailableLabel: 'usage unavailable',
              suffix: 'estimated'
            })}
          </span>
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
