import {
  DEFAULT_CLEANUP_MODEL,
  DEFAULT_TRANSCRIPTION_MODEL,
  isSupportedCleanupModel,
  isSupportedTranscriptionModel
} from './modelRegistry';
import type { CleanupStyle } from './dictation';

export const DEFAULT_DICTATION_SHORTCUT = 'CommandOrControl+Shift+Space';

export interface AppSettings {
  apiKey: string;
  dictationShortcut: string;
  lastCleanupStyle: CleanupStyle;
  transcriptionMode: TranscriptionMode;
  transcriptionModel: string;
  cleanupModel: string;
  modelDefaultsVersion: number;
  returnBehavior: ReturnBehavior;
  historyLimit: number;
  monthlyBudgetEnabled: boolean;
  monthlyBudgetUsd: number;
  budgetWarningThresholdPercent: number;
  onboardingCompleted: boolean;
}

export type ReturnBehavior = 'copy' | 'autoPaste';
export type TranscriptionMode = 'live' | 'file';

export const DEFAULT_HISTORY_LIMIT = 50;
export const MIN_HISTORY_LIMIT = 1;
export const MAX_HISTORY_LIMIT = 300;
export const DEFAULT_MONTHLY_BUDGET_USD = 10;
export const MIN_MONTHLY_BUDGET_USD = 0.01;
export const MAX_MONTHLY_BUDGET_USD = 10000;
export const DEFAULT_BUDGET_WARNING_THRESHOLD_PERCENT = 80;
export const MIN_BUDGET_WARNING_THRESHOLD_PERCENT = 1;
export const MAX_BUDGET_WARNING_THRESHOLD_PERCENT = 100;

export interface DeliveryResult {
  behavior: ReturnBehavior;
  pasted: boolean;
  message: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  apiKey: '',
  dictationShortcut: DEFAULT_DICTATION_SHORTCUT,
  lastCleanupStyle: 'default',
  transcriptionMode: 'live',
  transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
  cleanupModel: DEFAULT_CLEANUP_MODEL,
  modelDefaultsVersion: 1,
  returnBehavior: 'copy',
  historyLimit: DEFAULT_HISTORY_LIMIT,
  monthlyBudgetEnabled: false,
  monthlyBudgetUsd: DEFAULT_MONTHLY_BUDGET_USD,
  budgetWarningThresholdPercent: DEFAULT_BUDGET_WARNING_THRESHOLD_PERCENT,
  onboardingCompleted: false
};

export interface SaveSettingsResult {
  settings: AppSettings;
  dictationShortcutRegistered: boolean;
}

export function clampHistoryLimit(value: unknown): number {
  const numericValue = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(numericValue)) {
    return DEFAULT_HISTORY_LIMIT;
  }

  return Math.min(Math.max(Math.trunc(numericValue), MIN_HISTORY_LIMIT), MAX_HISTORY_LIMIT);
}

export function normalizeTranscriptionModel(value: unknown): string {
  const model = typeof value === 'string' ? value.trim() : '';
  return isSupportedTranscriptionModel(model) ? model : DEFAULT_TRANSCRIPTION_MODEL;
}

export function normalizeCleanupModel(value: unknown): string {
  const model = typeof value === 'string' ? value.trim() : '';
  return isSupportedCleanupModel(model) ? model : DEFAULT_CLEANUP_MODEL;
}

export function clampMonthlyBudgetUsd(value: unknown): number {
  const numericValue = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(numericValue)) {
    return DEFAULT_MONTHLY_BUDGET_USD;
  }

  return Math.min(
    Math.max(roundCurrency(numericValue), MIN_MONTHLY_BUDGET_USD),
    MAX_MONTHLY_BUDGET_USD
  );
}

export function clampBudgetWarningThresholdPercent(value: unknown): number {
  const numericValue = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(numericValue)) {
    return DEFAULT_BUDGET_WARNING_THRESHOLD_PERCENT;
  }

  return Math.min(
    Math.max(Math.trunc(numericValue), MIN_BUDGET_WARNING_THRESHOLD_PERCENT),
    MAX_BUDGET_WARNING_THRESHOLD_PERCENT
  );
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}
