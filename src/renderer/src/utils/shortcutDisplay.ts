import type { PlatformName } from '../../../shared/platform';

export function formatShortcutForDisplay(accelerator: string, platform: PlatformName): string {
  return accelerator
    .split('+')
    .map((part) => {
      switch (part) {
        case 'CommandOrControl':
          return platform === 'win32' ? 'Ctrl' : '⌘';
        case 'Command':
          return '⌘';
        case 'Control':
          return platform === 'win32' ? 'Ctrl' : '⌃';
        case 'Alt':
          return platform === 'win32' ? 'Alt' : '⌥';
        case 'Shift':
          return '⇧';
        case 'Space':
          return 'Space';
        default:
          return part.length === 1 ? part.toUpperCase() : part;
      }
    })
    .join(' ');
}

export function acceleratorFromKeyboardEvent(event: KeyboardEvent): string | null {
  const parts: string[] = [];

  if (event.metaKey || event.ctrlKey) {
    parts.push('CommandOrControl');
  }

  if (event.altKey) {
    parts.push('Alt');
  }

  if (event.shiftKey) {
    parts.push('Shift');
  }

  const key = event.key;

  if (key === 'Control' || key === 'Meta' || key === 'Alt' || key === 'Shift') {
    return null;
  }

  if (key === ' ') {
    parts.push('Space');
  } else if (key.length === 1) {
    parts.push(key.toUpperCase());
  } else {
    parts.push(key);
  }

  return parts.length > 0 ? parts.join('+') : null;
}
