import { globalShortcut } from 'electron';
import type { AppState } from './appState';
import { sendRecorderCommand } from './windows/mainWindow';
import type { AppSettings } from '../shared/settings';
import {
  CLEANUP_STYLES,
  DEFAULT_SHORTCUT_REGISTRATION_STATE,
  type CleanupStyle,
  type ShortcutRegistrationState
} from '../shared/dictation';

export function registerCleanupShortcuts(state: AppState): ShortcutRegistrationState {
  const registrations: ShortcutRegistrationState = { ...DEFAULT_SHORTCUT_REGISTRATION_STATE };

  for (const style of CLEANUP_STYLES) {
    registrations[style] = registerStyleShortcut(
      state,
      state.settings.cleanupShortcuts[style],
      style
    );
  }

  state.cleanupShortcutRegistered = registrations;

  return registrations;
}

export function rebindShortcut(state: AppState, nextSettings: AppSettings): void {
  unregisterCleanupShortcuts(state.settings);
  state.settings = nextSettings;
  registerCleanupShortcuts(state);
}

export function shortcutsChanged(nextSettings: AppSettings, previousSettings: AppSettings): boolean {
  return CLEANUP_STYLES.some(
    (style) => nextSettings.cleanupShortcuts[style] !== previousSettings.cleanupShortcuts[style]
  );
}

export function allCleanupShortcutsRegistered(state: AppState): boolean {
  return CLEANUP_STYLES.every((style) => state.cleanupShortcutRegistered[style]);
}

function registerStyleShortcut(
  state: AppState,
  shortcut: string,
  cleanupStyle: CleanupStyle
): boolean {
  try {
    const registered = globalShortcut.register(shortcut, () => {
      sendRecorderCommand(state, 'recorder:toggle-from-shortcut', cleanupStyle);
    });

    if (!registered) {
      console.warn(`Unable to register ${cleanupStyle} shortcut: ${shortcut}`);
    }

    return registered;
  } catch (error) {
    console.warn(`Unable to register ${cleanupStyle} shortcut: ${shortcut}`, error);
    return false;
  }
}

function unregisterCleanupShortcuts(settings: AppSettings): void {
  for (const style of CLEANUP_STYLES) {
    globalShortcut.unregister(settings.cleanupShortcuts[style]);
  }
}
