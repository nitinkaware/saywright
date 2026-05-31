import { useMemo } from 'react';
import { MAX_HISTORY_LIMIT } from '../../../../shared/settings';
import { useHistoryActions } from '../../hooks/useHistory';
import { useRecoveryActions } from '../../hooks/useRecoveryActions';
import { useAppStore } from '../../state/appStore';
import { HistoryRow } from './HistoryRow';
import { RecoveryRow } from './RecoveryRow';
import './HistoryView.css';

export function HistoryView() {
  const history = useAppStore((s) => s.history);
  const recoveryRuns = useAppStore((s) => s.recoveryRuns);
  const historySearch = useAppStore((s) => s.historySearch);
  const setHistorySearch = useAppStore((s) => s.setHistorySearch);
  const settings = useAppStore((s) => s.settings);
  const { copyEntry, deleteEntry } = useHistoryActions();
  const { retryRecovery, deleteRecovery, copyRawRecovery, busyRecoveryId } = useRecoveryActions();

  const filtered = useMemo(() => {
    const query = historySearch.trim().toLowerCase();

    if (!query) {
      return history;
    }

    return history.filter((entry) => entry.cleanedText.toLowerCase().includes(query));
  }, [history, historySearch]);

  const hasEntries = history.length > 0;
  const hasMatches = filtered.length > 0;
  const failedRecoveryRuns = recoveryRuns.filter((run) => run.status === 'failed');
  const hasRecoveryRuns = failedRecoveryRuns.length > 0;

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

      {hasRecoveryRuns ? (
        <section className="history-view__recovery" aria-label="Retryable recordings">
          <div className="history-view__section-heading">
            <h2>needs action</h2>
            <span className="mono-micro">{failedRecoveryRuns.length} recordings</span>
          </div>
          <ul className="history-view__list history-view__list--recovery">
            {failedRecoveryRuns.map((run) => (
              <RecoveryRow
                key={run.id}
                run={run}
                onRetry={retryRecovery}
                onDelete={deleteRecovery}
                onCopyRaw={copyRawRecovery}
                busy={busyRecoveryId === run.id}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {!hasEntries ? (
        <p className="history-view__empty">
          {hasRecoveryRuns ? 'no completed entries yet.' : 'nothing yet.'}
        </p>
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
