import { globalShortcut } from 'electron';
import type { AppState } from './appState';
import { sendRecorderCommand } from './windows/mainWindow';
import type { AppSettings } from '../shared/settings';

export function registerDictationShortcut(state: AppState): boolean {
  const registered = registerShortcut(state, state.settings.dictationShortcut);
  state.dictationShortcutRegistered = registered;
  return registered;
}

export function rebindDictationShortcut(state: AppState, nextSettings: AppSettings): void {
  unregisterDictationShortcut(state.settings.dictationShortcut);
  state.settings = nextSettings;
  registerDictationShortcut(state);
}

export function dictationShortcutChanged(
  nextSettings: AppSettings,
  previousSettings: AppSettings
): boolean {
  return nextSettings.dictationShortcut !== previousSettings.dictationShortcut;
}

export function isDictationShortcutRegistered(state: AppState): boolean {
  return state.dictationShortcutRegistered;
}

function registerShortcut(state: AppState, shortcut: string): boolean {
  try {
    const registered = globalShortcut.register(shortcut, () => {
      sendRecorderCommand(state, 'recorder:toggle-from-shortcut');
    });

    if (!registered) {
      console.warn(`Unable to register dictation shortcut: ${shortcut}`);
    }

    return registered;
  } catch (error) {
    console.warn(`Unable to register dictation shortcut: ${shortcut}`, error);
    return false;
  }
}

function unregisterDictationShortcut(shortcut: string): void {
  globalShortcut.unregister(shortcut);
}
