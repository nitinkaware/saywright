import { useEffect, useState } from 'react';
import { Keycap } from '../../components/Keycap/Keycap';
import { acceleratorFromKeyboardEvent } from '../../utils/shortcutDisplay';
import './ShortcutRecorder.css';

interface ShortcutRecorderProps {
  value: string;
  onChange: (value: string) => void;
}

export function ShortcutRecorder({ value, onChange }: ShortcutRecorderProps) {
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
      className={`shortcut-recorder field ${capturing ? 'shortcut-recorder--capturing' : ''}`}
      aria-label={capturing ? "Press keys to set dictation shortcut" : "Change dictation shortcut"}
      onClick={() => setCapturing(true)}
      onBlur={() => setCapturing(false)}
    >
      {capturing ? 'Press keys…' : <Keycap shortcut={value} />}
    </button>
  );
}
