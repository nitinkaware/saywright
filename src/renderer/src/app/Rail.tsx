import clsx from 'clsx';
import { APP_VIEWS, viewLabel, type AppView } from './router';
import { useAppStore } from '../state/appStore';
import './Rail.css';

export function Rail() {
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);

  return (
    <nav className="rail app-shell__rail" aria-label="Primary">
      <div className="rail__brand">
        <span className="rail__mark mono-micro">Saywright</span>
      </div>
      <ul className="rail__list">
        {APP_VIEWS.map((view) => (
          <li key={view}>
            <button
              type="button"
              className={clsx('rail__item', activeView === view && 'rail__item--active')}
              aria-current={activeView === view ? 'page' : undefined}
              onClick={() => setActiveView(view)}
            >
              {viewLabel(view)}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
