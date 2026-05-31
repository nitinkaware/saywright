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
          <span
            className={`history-row__preview ${expanded ? 'history-row__preview--expanded' : ''}`}
          >
            {entry.cleanedText}
          </span>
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
    </li>
  );
}
