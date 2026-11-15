import { app } from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  DEFAULT_DICTATION_SHORTCUT,
  DEFAULT_SETTINGS,
  clampBudgetWarningThresholdPercent,
  clampHistoryLimit,
  clampMonthlyBudgetUsd,
  normalizeCleanupModel,
  normalizeTranscriptionModel,
  type AppSettings
} from '../shared/settings';
import { normalizeCleanupStyle, type CleanupStyle } from '../shared/dictation';
import { canAutoPasteOnPlatform } from '../shared/platform';

const SETTINGS_FILE = 'settings.json';

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await readFile(settingsPath(), 'utf8');
    const settings = normalizeSettings(JSON.parse(raw));
    assertDictationShortcut(settings);
    return settings;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  const normalized = normalizeSettings(settings);
  assertDictationShortcut(normalized);
  const path = settingsPath();

  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');

  return normalized;
}

export async function patchLastCleanupStyle(
  settings: AppSettings,
  lastCleanupStyle: CleanupStyle
): Promise<AppSettings> {
  if (settings.lastCleanupStyle === lastCleanupStyle) {
    return settings;
  }

  return saveSettings({ ...settings, lastCleanupStyle });
}

export function normalizeSettings(candidate: unknown): AppSettings {
  const source = isRecord(candidate) ? candidate : {};
  const returnBehavior = readReturnBehavior(source.returnBehavior);
  // Upgrade the previous default pair once; keep independently selected models.
  const upgradeDefaults = source.modelDefaultsVersion !== DEFAULT_SETTINGS.modelDefaultsVersion &&
    source.transcriptionModel === 'whisper-1' && source.cleanupModel === 'gpt-5.4-mini';

  return {
    apiKey: readOptionalString(source.apiKey),
    dictationShortcut: readDictationShortcut(source),
    lastCleanupStyle: normalizeCleanupStyle(source.lastCleanupStyle),
    transcriptionMode: source.transcriptionMode === 'file' ? 'file' : DEFAULT_SETTINGS.transcriptionMode,
    transcriptionModel: upgradeDefaults
      ? DEFAULT_SETTINGS.transcriptionModel
      : normalizeTranscriptionModel(source.transcriptionModel),
    cleanupModel: upgradeDefaults
      ? DEFAULT_SETTINGS.cleanupModel
      : normalizeCleanupModel(source.cleanupModel),
    modelDefaultsVersion: DEFAULT_SETTINGS.modelDefaultsVersion,
    returnBehavior: canAutoPasteOnPlatform(process.platform) ? returnBehavior : 'copy',
    historyLimit: clampHistoryLimit(source.historyLimit),
    monthlyBudgetEnabled: source.monthlyBudgetEnabled === true,
    monthlyBudgetUsd: clampMonthlyBudgetUsd(source.monthlyBudgetUsd),
    budgetWarningThresholdPercent: clampBudgetWarningThresholdPercent(
      source.budgetWarningThresholdPercent
    ),
    onboardingCompleted: source.onboardingCompleted === true
  };
}

function readDictationShortcut(source: Record<string, unknown>): string {
  if (typeof source.dictationShortcut === 'string' && source.dictationShortcut.trim()) {
    return source.dictationShortcut.trim();
  }

  const shortcuts = isRecord(source.cleanupShortcuts) ? source.cleanupShortcuts : {};

  return readString(shortcuts.default ?? source.shortcut, DEFAULT_DICTATION_SHORTCUT);
}

export function assertDictationShortcut(settings: AppSettings): void {
  if (!settings.dictationShortcut.trim()) {
    throw new Error('Dictation shortcut is required.');
  }
}

function settingsPath(): string {
  return join(app.getPath('userData'), SETTINGS_FILE);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function readOptionalString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readReturnBehavior(value: unknown): AppSettings['returnBehavior'] {
  return value === 'autoPaste' ? 'autoPaste' : DEFAULT_SETTINGS.returnBehavior;
}
