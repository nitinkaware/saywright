import { processingPresentation } from '../recorder/processingPresentation';
import { formatShortcutForDisplay } from '../utils/shortcutDisplay';
import { formatUsd } from '../../../shared/format';
import { useAppStore } from '../state/appStore';
import './StatusBar.css';

export function StatusBar() {
  const recorderState = useAppStore((s) => s.recorderState);
  const timer = useAppStore((s) => s.timer);
  const processingPhase = useAppStore((s) => s.processingPhase);
  const message = useAppStore((s) => s.message);
  const settings = useAppStore((s) => s.settings);
  const history = useAppStore((s) => s.history);
  const usageSummary = useAppStore((s) => s.usageSummary);
  const cleanupShortcutRegistered = useAppStore((s) => s.cleanupShortcutRegistered);

  let left = '· idle';

  switch (recorderState) {
    case 'recording':
      left = `· recording ${timer}`;
      break;
    case 'processing': {
      const hint = processingPresentation(processingPhase, message).statusHint;
      left = `· processing  ${hint}`;
      break;
    }
    case 'done':
      left = '· done';
      break;
    case 'error':
      left = '· error';
      break;
    default:
      break;
  }

  const shortcut = cleanupShortcutRegistered.default
    ? `${formatShortcutForDisplay(settings.cleanupShortcuts.default, window.wisper.platform)}  to record`
    : 'shortcut unavailable';

  return (
    <footer className="statusbar app-shell__statusbar" aria-live="polite">
      <span className="statusbar__segment mono-micro">{left}</span>
      <span className="statusbar__segment mono-micro statusbar__center">{shortcut}</span>
      <span className="statusbar__segment mono-micro statusbar__right">
        {formatUsd(usageSummary.month.totalCostUsd)} month · {history.length} entries ·{' '}
        {settings.cleanupModel}
      </span>
    </footer>
  );
}
