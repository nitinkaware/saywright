import type { DictationHistoryEntry } from './history';
import type { ActiveProcessingPhase } from './overlay';
import type { DeliveryResult } from './settings';
import type { MonthlyBudgetStatus } from './budget';
import type { UsageSummary } from './usage';
import type { DictationRecoveryRun } from './recovery';

export const CLEANUP_STYLES = ['default', 'clear', 'polished'] as const;

export type CleanupStyle = (typeof CLEANUP_STYLES)[number];

export type CleanupShortcuts = Record<CleanupStyle, string>;

export type ShortcutRegistrationState = Record<CleanupStyle, boolean>;

export const CLEANUP_STYLE_LABELS: Record<CleanupStyle, string> = {
  default: 'Default',
  clear: 'Clear',
  polished: 'Polished'
};

export const DEFAULT_CLEANUP_SHORTCUTS: CleanupShortcuts = {
  default: 'CommandOrControl+Shift+Space',
  clear: 'CommandOrControl+Shift+C',
  polished: 'CommandOrControl+Shift+P'
};

export const DEFAULT_SHORTCUT_REGISTRATION_STATE: ShortcutRegistrationState = {
  default: false,
  clear: false,
  polished: false
};

export function normalizeCleanupStyle(value: unknown): CleanupStyle {
  switch (value) {
    case 'default':
    case 'clear':
    case 'polished':
      return value;
    default:
      return 'default';
  }
}

export interface DictationRunInput {
  apiKey?: string;
  audioBuffer: ArrayBuffer;
  audioDurationMs: number;
  mimeType: string;
  transcriptionModel: string;
  cleanupModel: string;
  cleanupStyle: CleanupStyle;
}

export type DictationCompletionWarning = 'historySaveFailed';

export interface DictationRunResult {
  cleanedText: string;
  delivery: DeliveryResult;
  history: DictationHistoryEntry[];
  recoveryRuns: DictationRecoveryRun[];
  usageSummary: UsageSummary;
  budgetStatus: MonthlyBudgetStatus;
  warnings: DictationCompletionWarning[];
}

export type DictationPhase = ActiveProcessingPhase;

export function formatDictationCompletionMessage(
  result: Pick<DictationRunResult, 'delivery' | 'budgetStatus' | 'warnings'>,
  options?: { recovered?: boolean }
): string {
  const base = result.budgetStatus.message || result.delivery.message;

  if (result.warnings.includes('historySaveFailed')) {
    return `${base} History save failed — retry from History when ready.`;
  }

  if (options?.recovered) {
    return result.budgetStatus.message || `Recovered recording. ${result.delivery.message}`;
  }

  return base;
}
