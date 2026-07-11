import { clipboard, ipcMain } from 'electron';
import type { AppState } from '../appState';
import { runDictation } from '../dictationRun';
import {
  closeHistoryStore,
  deleteHistoryEntry,
  initializeHistoryStore,
  pruneHistory,
  safeListHistory
} from '../historyStore';
import { safeGetUsageSummary } from '../usageStore';
import {
  cleanupRecoveryRuns,
  deleteRecoveryRun,
  safeListPublicRecoveryRuns
} from '../recoveryStore';
import {
  getHealthSummary,
  openPrivacyPane,
  promptAccessibilityAccess,
  requestMicrophoneAccess,
  testApiKey
} from '../healthService';
import { retryRecoveryRun } from '../dictationRecovery';
import {
  assertDictationShortcut,
  loadSettings,
  normalizeSettings,
  patchLastCleanupStyle,
  saveSettings
} from '../settingsStore';
import {
  exportVocabularyJson,
  importVocabularyJson,
  loadVocabulary,
  saveVocabulary
} from '../vocabularyStore';
import { dictationShortcutChanged, isDictationShortcutRegistered, rebindDictationShortcut } from '../shortcuts';
import { updateTrayMenu } from '../trayMenu';
import { hideOverlay, sendOverlayState, showOverlay } from '../windows/overlayWindow';
import { sendRecorderCommand } from '../windows/mainWindow';
import type { DictationRunInput, DictationRunResult } from '../../shared/dictation';
import { normalizeCleanupStyle } from '../../shared/dictation';
import type { DictationHistoryEntry } from '../../shared/history';
import type { OverlayState } from '../../shared/overlay';
import type { SaveSettingsResult } from '../../shared/settings';
import type { UsageSummary } from '../../shared/usage';
import type { HealthCheckResult, HealthSummary, PrivacyPaneTarget } from '../../shared/health';
import type { DictationRecoveryRun } from '../../shared/recovery';
import type { VocabularyEntry } from '../../shared/vocabulary';

export function registerIpcHandlers(state: AppState): void {
  ipcMain.handle('dictation:run', async (event, input: DictationRunInput) => {
    const sender = event.sender;

    return runDictation(input, {
      returnBehavior: state.settings.returnBehavior,
      historyLimit: state.settings.historyLimit,
      budget: {
        monthlyBudgetEnabled: state.settings.monthlyBudgetEnabled,
        monthlyBudgetUsd: state.settings.monthlyBudgetUsd,
        budgetWarningThresholdPercent: state.settings.budgetWarningThresholdPercent
      },
      onPhase: (phase) => {
        sender.send('dictation:phase', phase);
      }
    });
  });

  ipcMain.handle('clipboard:write-text', (_event, text: string) => {
    clipboard.writeText(text);
    return true;
  });

  ipcMain.handle('history:list', (): DictationHistoryEntry[] =>
    safeListHistory(state.settings.historyLimit)
  );

  ipcMain.handle('recovery:list', (): DictationRecoveryRun[] => safeListPublicRecoveryRuns());

  ipcMain.handle('recovery:retry', async (_event, id: unknown): Promise<DictationRunResult> => {
    if (typeof id !== 'string' || !id) {
      throw new Error('Invalid recovery recording id.');
    }

    return retryRecoveryRun(id, {
      apiKey: state.settings.apiKey,
      historyLimit: state.settings.historyLimit,
      budget: {
        monthlyBudgetEnabled: state.settings.monthlyBudgetEnabled,
        monthlyBudgetUsd: state.settings.monthlyBudgetUsd,
        budgetWarningThresholdPercent: state.settings.budgetWarningThresholdPercent
      }
    });
  });

  ipcMain.handle('recovery:delete', (_event, id: unknown): DictationRecoveryRun[] => {
    if (typeof id !== 'string' || !id) {
      throw new Error('Invalid recovery recording id.');
    }

    deleteRecoveryRun(id);
    return safeListPublicRecoveryRuns();
  });

  ipcMain.handle('vocabulary:list', (): Promise<VocabularyEntry[]> => loadVocabulary());

  ipcMain.handle('vocabulary:save', (_event, entries: unknown): Promise<VocabularyEntry[]> => {
    if (!Array.isArray(entries)) {
      throw new Error('Vocabulary must be a list of entries.');
    }

    return saveVocabulary(entries as VocabularyEntry[]);
  });

  ipcMain.handle('vocabulary:import-json', (_event, rawJson: unknown): Promise<VocabularyEntry[]> => {
    if (typeof rawJson !== 'string') {
      throw new Error('Vocabulary import must be JSON text.');
    }

    return importVocabularyJson(rawJson);
  });

  ipcMain.handle('vocabulary:export-json', (): Promise<string> => exportVocabularyJson());

  ipcMain.handle('usage:summary', (): UsageSummary => safeGetUsageSummary());

  ipcMain.handle('health:get-summary', (): HealthSummary => getHealthSummary(state));

  ipcMain.handle('health:test-api-key', (): Promise<HealthCheckResult> => testApiKey(state));

  ipcMain.handle('health:request-microphone', (): Promise<HealthCheckResult> =>
    requestMicrophoneAccess()
  );

  ipcMain.handle('health:prompt-accessibility', (): HealthCheckResult =>
    promptAccessibilityAccess()
  );

  ipcMain.handle('system:open-privacy-pane', (_event, target: PrivacyPaneTarget): Promise<void> =>
    openPrivacyPane(target)
  );

  ipcMain.handle('history:delete', (_event, id: unknown): DictationHistoryEntry[] => {
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
      throw new Error('Invalid history entry id.');
    }

    deleteHistoryEntry(id);
    return safeListHistory(state.settings.historyLimit);
  });

  ipcMain.on('overlay:update', (_event, overlayState: OverlayState) => {
    if (overlayState.state === 'idle') {
      sendOverlayState(state, overlayState);
      hideOverlay(state);
      return;
    }

    showOverlay(state, overlayState);
  });

  ipcMain.on('overlay:hide', () => {
    hideOverlay(state);
  });

  ipcMain.on('overlay:cancel-recording', () => {
    sendRecorderCommand(state, 'recorder:cancel-from-overlay');
  });

  ipcMain.on('overlay:set-cleanup-style', (_event, cleanupStyle: unknown) => {
    sendRecorderCommand(state, 'recorder:set-cleanup-style', normalizeCleanupStyle(cleanupStyle));
  });

  ipcMain.handle('settings:get', (): SaveSettingsResult => ({
    settings: state.settings,
    dictationShortcutRegistered: state.dictationShortcutRegistered
  }));

  ipcMain.handle(
    'settings:patch-last-cleanup-style',
    async (_event, candidate: unknown): Promise<SaveSettingsResult> => {
      const lastCleanupStyle = normalizeCleanupStyle(candidate);
      state.settings = await patchLastCleanupStyle(state.settings, lastCleanupStyle);

      return {
        settings: state.settings,
        dictationShortcutRegistered: state.dictationShortcutRegistered
      };
    }
  );

  ipcMain.handle('settings:save', async (_event, candidate: unknown): Promise<SaveSettingsResult> => {
    const nextSettings = normalizeSettings(candidate);
    assertDictationShortcut(nextSettings);

    if (dictationShortcutChanged(nextSettings, state.settings) || !isDictationShortcutRegistered(state)) {
      rebindDictationShortcut(state, nextSettings);
    } else {
      state.settings = nextSettings;
    }

    state.settings = await saveSettings(state.settings);

    try {
      pruneHistory(state.settings.historyLimit);
    } catch (error) {
      console.warn('Unable to prune dictation history.', error);
    }

    updateTrayMenu(state);

    return {
      settings: state.settings,
      dictationShortcutRegistered: state.dictationShortcutRegistered
    };
  });
}

export async function bootstrapApp(state: AppState): Promise<void> {
  state.settings = await loadSettings();

  try {
    await initializeHistoryStore();
    cleanupRecoveryRuns();
    pruneHistory(state.settings.historyLimit);
  } catch (error) {
    console.warn('History database is not available.', error);
  }
}

export function teardownApp(state: AppState): void {
  clearTimeout(state.overlayHideTimer);
  closeHistoryStore();
}
