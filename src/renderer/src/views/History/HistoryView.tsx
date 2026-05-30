import { useMemo } from 'react';
import { MAX_HISTORY_LIMIT } from '../../../../shared/settings';
import { useHistoryActions } from '../../hooks/useHistory';
import { useAppStore } from '../../state/appStore';
import { HistoryRow } from './HistoryRow';
import './HistoryView.css';

export function HistoryView() {
  const history = useAppStore((s) => s.history);
  const historySearch = useAppStore((s) => s.historySearch);
  const setHistorySearch = useAppStore((s) => s.setHistorySearch);
  const settings = useAppStore((s) => s.settings);
  const { copyEntry, deleteEntry } = useHistoryActions();

  const filtered = useMemo(() => {
    const query = historySearch.trim().toLowerCase();

    if (!query) {
      return history;
    }

    return history.filter((entry) => entry.cleanedText.toLowerCase().includes(query));
  }, [history, historySearch]);

  const hasEntries = history.length > 0;
  const hasMatches = filtered.length > 0;

  return (
    <div className="view-panel history-view">
      <header className="history-view__toolbar field-toolbar">
        <label className="history-view__search mono-micro">
          <span className="history-view__search-label">search</span>
          <input
            className="history-view__search-input field-input"
            type="search"
            value={historySearch}
            placeholder="filter"
            onChange={(event) => setHistorySearch(event.target.value)}
          />
        </label>
        <span className="history-view__count mono-micro">
          {filtered.length} / {settings.historyLimit}
        </span>
      </header>

      {!hasEntries ? (
        <p className="history-view__empty">nothing yet.</p>
      ) : !hasMatches ? (
        <p className="history-view__empty history-view__empty--muted">no matches.</p>
      ) : (
        <ul className="history-view__list">
          {filtered.map((entry) => (
            <HistoryRow key={entry.id} entry={entry} onCopy={copyEntry} onDelete={deleteEntry} />
          ))}
        </ul>
      )}

      {hasEntries ? (
        <p className="history-view__hint mono-micro">
          retaining up to {Math.min(settings.historyLimit, MAX_HISTORY_LIMIT)} cleaned entries
        </p>
      ) : null}
    </div>
  );
}
