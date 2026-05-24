export interface AppSettings {
  apiKey: string;
  shortcut: string;
  transcriptionModel: string;
  cleanupModel: string;
  returnBehavior: ReturnBehavior;
  historyLimit: number;
}

export type ReturnBehavior = 'copy' | 'autoPaste';

export const DEFAULT_HISTORY_LIMIT = 50;
export const MIN_HISTORY_LIMIT = 1;
export const MAX_HISTORY_LIMIT = 300;

export interface DeliveryResult {
  behavior: ReturnBehavior;
  pasted: boolean;
  message: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  apiKey: '',
  shortcut: 'CommandOrControl+Shift+Space',
  transcriptionModel: 'whisper-1',
  cleanupModel: 'gpt-5.4-mini',
  returnBehavior: 'copy',
  historyLimit: DEFAULT_HISTORY_LIMIT
};

export interface SaveSettingsResult {
  settings: AppSettings;
  shortcutRegistered: boolean;
}

export function clampHistoryLimit(value: unknown): number {
  const numericValue = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(numericValue)) {
    return DEFAULT_HISTORY_LIMIT;
  }

  return Math.min(Math.max(Math.trunc(numericValue), MIN_HISTORY_LIMIT), MAX_HISTORY_LIMIT);
}
