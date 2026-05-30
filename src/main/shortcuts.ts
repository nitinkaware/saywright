import { globalShortcut } from 'electron';
import type { AppState } from './appState';
import { sendRecorderCommand } from './windows/mainWindow';

export function registerShortcut(state: AppState, shortcut: string): boolean {
  try {
    state.shortcutRegistered = globalShortcut.register(shortcut, () => {
      sendRecorderCommand(state, 'recorder:toggle-from-shortcut');
    });
  } catch (error) {
    console.warn(`Unable to register global shortcut: ${shortcut}`, error);
    state.shortcutRegistered = false;
  }

  if (!state.shortcutRegistered) {
    console.warn(`Unable to register global shortcut: ${shortcut}`);
  }

  return state.shortcutRegistered;
}

export function rebindShortcut(state: AppState, nextShortcut: string, previousShortcut: string): void {
  globalShortcut.unregister(previousShortcut);

  if (!registerShortcut(state, nextShortcut)) {
    registerShortcut(state, previousShortcut);
    throw new Error(
      `Shortcut "${nextShortcut}" could not be registered. It may be invalid or already used by another app.`
    );
  }
}
