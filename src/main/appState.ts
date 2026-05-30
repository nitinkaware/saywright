import type { BrowserWindow, Tray } from 'electron';
import type { OverlayState, RecorderState } from '../shared/overlay';
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/settings';

export interface AppState {
  mainWindow: BrowserWindow | null;
  overlayWindow: BrowserWindow | null;
  tray: Tray | null;
  settings: AppSettings;
  shortcutRegistered: boolean;
  recorderState: RecorderState;
  latestOverlayState: OverlayState | null;
  overlayHideTimer: NodeJS.Timeout | undefined;
  isQuitting: boolean;
}

export function createAppState(): AppState {
  return {
    mainWindow: null,
    overlayWindow: null,
    tray: null,
    settings: { ...DEFAULT_SETTINGS },
    shortcutRegistered: false,
    recorderState: 'idle',
    latestOverlayState: null,
    overlayHideTimer: undefined,
    isQuitting: false
  };
}
