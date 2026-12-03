import { formatShortcutForDisplay } from '../../utils/shortcutDisplay';
import './Keycap.css';

export function Keycap({ shortcut }: { shortcut: string }) {
  const keys = formatShortcutForDisplay(shortcut, window.saywright.platform).split(' ');

  return (
    <span className="keycaps">
      {keys.map((key, index) => <kbd key={`${key}-${index}`}>{key}</kbd>)}
    </span>
  );
}
