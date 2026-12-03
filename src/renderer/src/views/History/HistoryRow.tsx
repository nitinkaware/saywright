import { Copy, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { DictationHistoryEntry } from '../../../../shared/history';
import { formatUsd } from '../../../../shared/format';
import { CLEANUP_STYLE_LABELS } from '../../../../shared/dictation';
import { Badge } from '../../components/Badge/Badge';
import { IconButton } from '../../components/IconButton/IconButton';
import './HistoryRow.css';

interface HistoryRowProps {
  entry: DictationHistoryEntry;
  onCopy: (text: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export function HistoryRow({ entry, onCopy, onDelete }: HistoryRowProps) {
  const [expanded, setExpanded] = useState(false);
  const date = new Date(entry.createdAt);
  const time = Number.isNaN(date.getTime()) ? entry.createdAt : timeFormat.format(date);

  return (
    <li className="history-row">
      <button
        type="button"
        className="history-row__main"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
      >
        <span className={`history-row__preview ${expanded ? 'history-row__preview--expanded' : ''}`}>
          {entry.cleanedText}
        </span>
        <span className="history-row__meta">
          <time className="mono" dateTime={entry.createdAt}>{time}</time>
          <Badge>{CLEANUP_STYLE_LABELS[entry.cleanupStyle]}</Badge>
          <span className="mono">
            {formatUsd(entry.estimatedTotalCostUsd, { unavailableLabel: 'Cost unavailable', suffix: 'estimated' })}
          </span>
        </span>
      </button>
      <div className="history-row__actions">
        <IconButton icon={Copy} aria-label="Copy dictation" onClick={() => void onCopy(entry.cleanedText)} />
        <IconButton
          icon={Trash2}
          aria-label="Delete dictation"
          className="history-row__delete"
          onClick={() => void onDelete(entry.id)}
        />
      </div>
    </li>
  );
}
