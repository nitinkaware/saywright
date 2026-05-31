import { useAppStore } from '../state/appStore';
import { useOverlayBridge } from '../hooks/useOverlayBridge';
import { useRecorder } from '../hooks/useRecorder';
import { useSettingsBootstrap } from '../hooks/useSettings';
import { DictateView } from '../views/Dictate/DictateView';
import { HistoryView } from '../views/History/HistoryView';
import { SettingsView } from '../views/Settings/SettingsView';
import { SetupView } from '../views/Setup/SetupView';
import { UsageView } from '../views/Usage/UsageView';
import { Rail } from './Rail';
import { StatusBar } from './StatusBar';
import '../styles/base.css';
import '../styles/app.css';

export function App() {
  const activeView = useAppStore((s) => s.activeView);

  useSettingsBootstrap();
  const recorder = useRecorder();
  useOverlayBridge();

  return (
    <div className="app-shell">
      <Rail />
      <main className="app-shell__content">
        {activeView === 'setup' && <SetupView />}
        {activeView === 'dictate' && <DictateView recorder={recorder} />}
        {activeView === 'history' && <HistoryView />}
        {activeView === 'usage' && <UsageView />}
        {activeView === 'settings' && <SettingsView />}
      </main>
      <StatusBar />
    </div>
  );
}
