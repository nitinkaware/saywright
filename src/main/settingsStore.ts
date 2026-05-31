import { app } from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  DEFAULT_SETTINGS,
  clampBudgetWarningThresholdPercent,
  clampHistoryLimit,
  clampMonthlyBudgetUsd,
  normalizeCleanupModel,
  normalizeTranscriptionModel,
  type AppSettings
} from '../shared/settings';
import { canAutoPasteOnPlatform } from '../shared/platform';

const SETTINGS_FILE = 'settings.json';

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await readFile(settingsPath(), 'utf8');
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  const normalized = normalizeSettings(settings);
  const path = settingsPath();

  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');

  return normalized;
}

export function normalizeSettings(candidate: unknown): AppSettings {
  const source = isRecord(candidate) ? candidate : {};
  const returnBehavior = readReturnBehavior(source.returnBehavior);

  return {
    apiKey: readOptionalString(source.apiKey),
    shortcut: readString(source.shortcut, DEFAULT_SETTINGS.shortcut),
    transcriptionModel: normalizeTranscriptionModel(source.transcriptionModel),
    cleanupModel: normalizeCleanupModel(source.cleanupModel),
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
