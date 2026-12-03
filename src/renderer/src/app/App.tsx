import { useEffect } from 'react';
import { useAppStore } from '../state/appStore';
import { useOverlayBridge } from '../hooks/useOverlayBridge';
import { useRecorder } from '../hooks/useRecorder';
import { useSettingsBootstrap } from '../hooks/useSettings';
import { DictateView } from '../views/Dictate/DictateView';
import { HistoryView } from '../views/History/HistoryView';
import { SettingsView } from '../views/Settings/SettingsView';
import { SetupView } from '../views/Setup/SetupView';
import { UsageView } from '../views/Usage/UsageView';
import { Sidebar } from './Sidebar';
import { APP_VIEWS } from './router';
import '../styles/base.css';
import '../styles/app.css';

export function App() {
  const activeView = useAppStore((s) => s.activeView);

  useSettingsBootstrap();
  const recorder = useRecorder();
  useOverlayBridge();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const mac = window.saywright.platform === 'darwin';
      if (event.defaultPrevented || event.altKey || event.shiftKey ||
          event.metaKey !== mac || event.ctrlKey === mac) return;

      const view = APP_VIEWS[Number(event.key) - 1];
      if (view) {
        event.preventDefault();
        useAppStore.getState().setActiveView(view);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="app-shell__content" aria-labelledby="view-title">
        {activeView === 'setup' && <SetupView />}
        {activeView === 'dictate' && <DictateView recorder={recorder} />}
        {activeView === 'history' && <HistoryView />}
        {activeView === 'usage' && <UsageView />}
        {activeView === 'settings' && <SettingsView />}
      </main>
    </div>
  );
}
