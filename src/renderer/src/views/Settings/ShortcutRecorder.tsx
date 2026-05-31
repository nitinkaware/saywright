import { useEffect, useState } from 'react';
import type { PlatformName } from '../../../../shared/platform';
import { acceleratorFromKeyboardEvent, formatShortcutForDisplay } from '../../utils/shortcutDisplay';
import './ShortcutRecorder.css';

interface ShortcutRecorderProps {
  value: string;
  platform: PlatformName;
  onChange: (value: string) => void;
}

export function ShortcutRecorder({ value, platform, onChange }: ShortcutRecorderProps) {
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    if (!capturing) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      event.preventDefault();
      event.stopPropagation();

      const accelerator = acceleratorFromKeyboardEvent(event);

      if (!accelerator) {
        return;
      }

      onChange(accelerator);
      setCapturing(false);
    };

    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [capturing, onChange]);

  return (
    <button
      type="button"
      className={`shortcut-recorder mono ${capturing ? 'shortcut-recorder--capturing' : ''}`}
      onClick={() => setCapturing(true)}
      onBlur={() => setCapturing(false)}
    >
      {capturing ? 'press keys…' : formatShortcutForDisplay(value, platform)}
    </button>
  );
}
