import type { PlatformName } from '../../../shared/platform';

const MAC_MODIFIER_ORDER = new Map([
  ['⌃', 0],
  ['⌥', 1],
  ['⇧', 2],
  ['⌘', 3]
]);

export function formatShortcutForDisplay(accelerator: string, platform: PlatformName): string {
  const keys = accelerator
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
    });

  if (platform === 'darwin') {
    const keyOrder = MAC_MODIFIER_ORDER.size;
    keys.sort((a, b) => (MAC_MODIFIER_ORDER.get(a) ?? keyOrder) - (MAC_MODIFIER_ORDER.get(b) ?? keyOrder));
  }

  return keys.join(' ');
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
