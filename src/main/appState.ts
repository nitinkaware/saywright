import type { BrowserWindow, Tray } from 'electron';
import type { HealthCheckResult } from '../shared/health';
import type { OverlayState, RecorderState } from '../shared/overlay';
import {
  DEFAULT_SETTINGS,
  type AppSettings
} from '../shared/settings';
import {
  DEFAULT_SHORTCUT_REGISTRATION_STATE,
  type ShortcutRegistrationState
} from '../shared/dictation';

interface ApiKeyTestCache {
  apiKey: string;
  cleanupModel: string;
  transcriptionModel: string;
  result: HealthCheckResult;
}

export interface AppState {
  mainWindow: BrowserWindow | null;
  overlayWindow: BrowserWindow | null;
  tray: Tray | null;
  settings: AppSettings;
  cleanupShortcutRegistered: ShortcutRegistrationState;
  recorderState: RecorderState;
  latestOverlayState: OverlayState | null;
  apiKeyTestCache: ApiKeyTestCache | null;
  overlayHideTimer: NodeJS.Timeout | undefined;
  isQuitting: boolean;
}

export function createAppState(): AppState {
  return {
    mainWindow: null,
    overlayWindow: null,
    tray: null,
    settings: { ...DEFAULT_SETTINGS, cleanupShortcuts: { ...DEFAULT_SETTINGS.cleanupShortcuts } },
    cleanupShortcutRegistered: { ...DEFAULT_SHORTCUT_REGISTRATION_STATE },
    recorderState: 'idle',
    latestOverlayState: null,
    apiKeyTestCache: null,
    overlayHideTimer: undefined,
    isQuitting: false
  };
}
