import type { BrowserWindow, Tray } from 'electron';
import type { HealthCheckResult } from '../shared/health';
import type { OverlayState, RecorderState } from '../shared/overlay';
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/settings';

interface ApiKeyTestCache {
  apiKey: string;
  cleanupModel: string;
  transcriptionMode: AppSettings['transcriptionMode'];
  transcriptionModel: string;
  result: HealthCheckResult;
}

export interface AppState {
  mainWindow: BrowserWindow | null;
  overlayWindow: BrowserWindow | null;
  tray: Tray | null;
  settings: AppSettings;
  groqApiKey: string;
  dictationShortcutRegistered: boolean;
  recorderState: RecorderState;
  latestOverlayState: OverlayState | null;
  overlayDisplayId: number | null;
  overlayPasteTarget: { pid: Promise<number | null>; stoppedFromOverlay: boolean } | null;
  apiKeyTestCache: ApiKeyTestCache | null;
  overlayHideTimer: NodeJS.Timeout | undefined;
  isQuitting: boolean;
}

export function createAppState(): AppState {
  return {
    mainWindow: null,
    overlayWindow: null,
    tray: null,
    settings: { ...DEFAULT_SETTINGS },
    groqApiKey: '',
    dictationShortcutRegistered: false,
    recorderState: 'idle',
    latestOverlayState: null,
    overlayDisplayId: null,
    overlayPasteTarget: null,
    apiKeyTestCache: null,
    overlayHideTimer: undefined,
    isQuitting: false
  };
}
