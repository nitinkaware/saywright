import { app } from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DEFAULT_CLEANUP_PROMPT, DEFAULT_SETTINGS, LEGACY_CLEANUP_PROMPTS, type AppSettings } from '../shared/settings';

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

  return {
    apiKey: readOptionalString(source.apiKey),
    shortcut: readString(source.shortcut, DEFAULT_SETTINGS.shortcut),
    transcriptionModel: readString(source.transcriptionModel, DEFAULT_SETTINGS.transcriptionModel),
    cleanupModel: readString(source.cleanupModel, DEFAULT_SETTINGS.cleanupModel),
    cleanupInstructions: readCleanupInstructions(source.cleanupInstructions)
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

function readCleanupInstructions(value: unknown): string {
  const instructions = readString(value, DEFAULT_SETTINGS.cleanupInstructions);

  if (LEGACY_CLEANUP_PROMPTS.includes(instructions)) {
    return DEFAULT_CLEANUP_PROMPT;
  }

  return instructions;
}
