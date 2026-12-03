import { History, Search } from 'lucide-react';
import { useMemo } from 'react';
import type { DictationHistoryEntry } from '../../../../shared/history';
import { ViewHeader } from '../../app/ViewHeader';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Field } from '../../components/Field/Field';
import { Group } from '../../components/Group/Group';
import { useHistoryActions } from '../../hooks/useHistory';
import { useRecoveryActions } from '../../hooks/useRecoveryActions';
import { useAppStore } from '../../state/appStore';
import { HistoryRow } from './HistoryRow';
import { RecoveryRow } from './RecoveryRow';
import './HistoryView.css';

interface HistoryDay {
  key: string;
  title: string;
  entries: DictationHistoryEntry[];
}

function groupByDay(entries: DictationHistoryEntry[]): HistoryDay[] {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const todayKey = today.toDateString();
  const yesterdayKey = yesterday.toDateString();
  const groups = new Map<string, HistoryDay>();

  for (const entry of entries) {
    const date = new Date(entry.createdAt);
    const key = date.toDateString();
    const group = groups.get(key);

    if (group) {
      group.entries.push(entry);
      continue;
    }

    const title = key === todayKey ? 'Today' : key === yesterdayKey ? 'Yesterday'
      : Number.isNaN(date.getTime()) ? 'Unknown date'
      : date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined
      });
    groups.set(key, { key, title, entries: [entry] });
  }

  return [...groups.values()];
}

export function HistoryView() {
  const history = useAppStore((s) => s.history);
  const recoveryRuns = useAppStore((s) => s.recoveryRuns);
  const historySearch = useAppStore((s) => s.historySearch);
  const setHistorySearch = useAppStore((s) => s.setHistorySearch);
  const historyLimit = useAppStore((s) => s.settings.historyLimit);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const { copyEntry, deleteEntry } = useHistoryActions();
  const { retryRecovery, deleteRecovery, copyRawRecovery, busyRecoveryId } = useRecoveryActions();
  const query = historySearch.trim().toLowerCase();
  const filtered = useMemo(
    () => query ? history.filter((entry) => entry.cleanedText.toLowerCase().includes(query)) : history,
    [history, query]
  );
  const groups = groupByDay(filtered);
  const failed = recoveryRuns.filter((run) => run.status === 'failed');

  return (
    <>
      <ViewHeader title="History" />
      <div className="view-panel history-view">
        <div className="history-view__toolbar">
          <div className="history-view__search">
            <Search size={15} strokeWidth={1.75} aria-hidden="true" />
            <Field
              aria-label="Search history"
              type="search"
              value={historySearch}
              placeholder="Search history"
              onChange={(event) => setHistorySearch(event.target.value)}
            />
          </div>
          <span className="text-footnote">{filtered.length} of {history.length}</span>
        </div>

        {failed.length > 0 && (
          <Group title={`Failed recordings (${failed.length})`} tone="warning">
            <ul className="history-view__list">
              {failed.map((run) => (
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
          </Group>
        )}

        {!history.length ? (
          <EmptyState icon={History} title={failed.length ? 'No completed dictations yet' : 'No dictations yet'} />
        ) : !groups.length ? (
          <EmptyState icon={Search} title="No results">Try a different search.</EmptyState>
        ) : groups.map((group) => (
          <section key={group.key} className="history-view__day">
            <h2>{group.title}</h2>
            <Group>
              <ul className="history-view__list">
                {group.entries.map((entry) => (
                  <HistoryRow key={entry.id} entry={entry} onCopy={copyEntry} onDelete={deleteEntry} />
                ))}
              </ul>
            </Group>
          </section>
        ))}

        <p className="text-footnote history-view__hint">
          Keeping up to {historyLimit} entries{' · '}
          <button type="button" onClick={() => setActiveView('settings')}>Change in Settings</button>
        </p>
      </div>
    </>
  );
}
