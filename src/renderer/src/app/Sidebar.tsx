import clsx from 'clsx';
import { ChartNoAxesColumn, History, Mic, Settings, ShieldCheck } from 'lucide-react';
import { formatUsd } from '../../../shared/format';
import { useAppStore } from '../state/appStore';
import { APP_VIEWS, viewLabel } from './router';
import './Sidebar.css';

const VIEW_ICONS = {
  dictate: Mic,
  history: History,
  usage: ChartNoAxesColumn,
  settings: Settings,
  setup: ShieldCheck
};

export function Sidebar() {
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const monthlySpend = useAppStore((s) => s.usageSummary.month.totalCostUsd);
  const recorderState = useAppStore((s) => s.recorderState);
  const timer = useAppStore((s) => s.timer);
  const setupNeedsAttention = useAppStore((s) =>
    s.healthSummary.overallStatus !== 'checking' && !s.healthSummary.requiredReady
  );
  const modifier = window.saywright.platform === 'darwin' ? 'Meta' : 'Control';

  return (
    <aside className="sidebar">
      <div className="sidebar__titlebar" />
      <nav className="sidebar__navigation" aria-label="Primary">
        <ul className="sidebar__list">
          {APP_VIEWS.map((view, index) => {
            const Icon = VIEW_ICONS[view];
            const label = viewLabel(view);
            const needsAttention = view === 'setup' && setupNeedsAttention;

            return (
              <li key={view}>
                <button
                  type="button"
                  className={clsx('sidebar__item', activeView === view && 'sidebar__item--active')}
                  aria-current={activeView === view ? 'page' : undefined}
                  aria-label={needsAttention ? 'Setup needs attention' : undefined}
                  aria-keyshortcuts={`${modifier}+${index + 1}`}
                  onClick={() => setActiveView(view)}
                >
                  <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                  {label}
                  {needsAttention && <span className="sidebar__warning" />}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <footer className="sidebar__footer">
        <div className="sidebar__recording" role="status">
          {recorderState === 'recording' && (
            <><span className="sidebar__recording-dot" />Recording <span className="mono">{timer}</span></>
          )}
          {recorderState === 'processing' && 'Processing recording'}
        </div>
        <span>{formatUsd(monthlySpend)} this month</span>
      </footer>
    </aside>
  );
}
