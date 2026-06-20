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
import { CLEANUP_STYLES, DEFAULT_CLEANUP_SHORTCUTS, type CleanupShortcuts } from '../shared/dictation';
import { canAutoPasteOnPlatform } from '../shared/platform';

const SETTINGS_FILE = 'settings.json';

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await readFile(settingsPath(), 'utf8');
    const settings = normalizeSettings(JSON.parse(raw));
    assertUniqueCleanupShortcuts(settings);
    return settings;
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      cleanupShortcuts: { ...DEFAULT_SETTINGS.cleanupShortcuts }
    };
  }
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  const normalized = normalizeSettings(settings);
  assertUniqueCleanupShortcuts(normalized);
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
    cleanupShortcuts: readCleanupShortcuts(source),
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

function readCleanupShortcuts(source: Record<string, unknown>): CleanupShortcuts {
  const shortcuts = isRecord(source.cleanupShortcuts) ? source.cleanupShortcuts : {};

  return {
    default: readString(
      shortcuts.default ?? source.shortcut,
      DEFAULT_CLEANUP_SHORTCUTS.default
    ),
    clear: readString(
      shortcuts.clear ?? source.clearShortcut,
      DEFAULT_CLEANUP_SHORTCUTS.clear
    ),
    polished: readString(
      shortcuts.polished ?? source.polishedShortcut,
      DEFAULT_CLEANUP_SHORTCUTS.polished
    )
  };
}

export function assertUniqueCleanupShortcuts(settings: AppSettings): void {
  const seen = new Map<string, string>();

  for (const style of CLEANUP_STYLES) {
    const shortcut = settings.cleanupShortcuts[style];
    const key = shortcut.toLowerCase();
    const previousLabel = seen.get(key);

    if (previousLabel) {
      throw new Error(`${styleLabel(style)} shortcut must be different from ${previousLabel} shortcut.`);
    }

    seen.set(key, styleLabel(style));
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

function styleLabel(style: string): string {
  return style.charAt(0).toUpperCase() + style.slice(1);
}
