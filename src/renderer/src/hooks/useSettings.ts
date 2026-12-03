import { useCallback, useEffect } from 'react';
import { resolveStartupView } from '../../../shared/setupRouting';
import {
  clampBudgetWarningThresholdPercent,
  clampHistoryLimit,
  clampMonthlyBudgetUsd,
  normalizeCleanupModel,
  normalizeTranscriptionModel,
  type AppSettings
} from '../../../shared/settings';
import type { HealthSummary } from '../../../shared/health';
import { useAppStore } from '../state/appStore';

export async function refreshHealthSummary(): Promise<HealthSummary> {
  const healthSummary = await window.saywright.getHealthSummary();
  useAppStore.getState().setHealthSummary(healthSummary);
  return healthSummary;
}

async function loadSettingsIntoStore(): Promise<void> {
  const {
    setSettings,
    setHistory,
    setRecoveryRuns,
    setVocabulary,
    setMessage,
    setActiveView,
    setHealthSummary
  } = useAppStore.getState();
  const result = await window.saywright.getSettings();
  setSettings(result.settings, result.dictationShortcutRegistered);
  const [history, recoveryRuns, vocabulary, usageSummary, healthSummary] = await Promise.all([
    window.saywright.getHistory(),
    window.saywright.getRecoveryRuns(),
    window.saywright.getVocabulary(),
    window.saywright.getUsageSummary(),
    window.saywright.getHealthSummary()
  ]);
  setHistory(history);
  setRecoveryRuns(recoveryRuns);
  setVocabulary(vocabulary);
  useAppStore.getState().setUsageSummary(usageSummary);
  setHealthSummary(healthSummary);

  if (!result.settings.apiKey) {
    setMessage('Enter an API key or set OPENAI_API_KEY, then start a recording.');
  }

  setActiveView(resolveStartupView(result.settings, healthSummary));
}

export function useSettingsBootstrap(): void {
  const setMessage = useAppStore((s) => s.setMessage);

  useEffect(() => {
    void loadSettingsIntoStore().catch((error) => {
      setMessage(error instanceof Error ? error.message : 'Unable to load settings.');
    });

    const unsubscribe = window.saywright.onSettingsChanged((result) => {
      const { setSettings, setMessage: setStatusMessage, setActiveView } = useAppStore.getState();
      setSettings(result.settings, result.dictationShortcutRegistered);
      void refreshHealthSummary().then((healthSummary) => {
        if (resolveStartupView(result.settings, healthSummary) === 'setup') {
          setActiveView('setup');
        }
      });
      setStatusMessage('Settings updated from tray.');
    });

    return unsubscribe;
  }, [setMessage]);
}

export function useSaveSettings(): (settings: AppSettings) => Promise<void> {
  const setSettings = useAppStore((s) => s.setSettings);
  const setHistory = useAppStore((s) => s.setHistory);
  const setUsageSummary = useAppStore((s) => s.setUsageSummary);
  const markSettingsSaved = useAppStore((s) => s.markSettingsSaved);

  return useCallback(
    async (settings: AppSettings) => {
      const previousLimit = useAppStore.getState().settings.historyLimit;
      const result = await window.saywright.saveSettings(settings);
      setSettings(result.settings, result.dictationShortcutRegistered);
      markSettingsSaved();
      const healthSummary = await refreshHealthSummary();

      if (resolveStartupView(result.settings, healthSummary) === 'setup') {
        useAppStore.getState().setActiveView('setup');
      }

      if (result.settings.historyLimit !== previousLimit) {
        const [history, usageSummary] = await Promise.all([
          window.saywright.getHistory(),
          window.saywright.getUsageSummary()
        ]);
        setHistory(history);
        setUsageSummary(usageSummary);
      }
    },
    [markSettingsSaved, setHistory, setSettings, setUsageSummary]
  );
}

type SettingsFormPayload = Omit<AppSettings, 'onboardingCompleted'>;

export function readSettingsFromForm(
  form: {
    apiKey: string;
    transcriptionMode: AppSettings['transcriptionMode'];
    transcriptionModel: string;
    cleanupModel: string;
    lastCleanupStyle: AppSettings['lastCleanupStyle'];
    dictationShortcut: string;
    returnBehavior: 'copy' | 'autoPaste';
    historyLimit: string;
    monthlyBudgetEnabled: boolean;
    monthlyBudgetUsd: string;
    budgetWarningThresholdPercent: string;
  },
  settings: AppSettings
): SettingsFormPayload {
  return {
    apiKey: form.apiKey.trim(),
    transcriptionMode: form.transcriptionMode,
    transcriptionModel: normalizeTranscriptionModel(form.transcriptionModel),
    cleanupModel: normalizeCleanupModel(form.cleanupModel),
    modelDefaultsVersion: settings.modelDefaultsVersion,
    dictationShortcut: form.dictationShortcut.trim(),
    lastCleanupStyle: form.lastCleanupStyle,
    returnBehavior: form.returnBehavior,
    historyLimit: clampHistoryLimit(form.historyLimit),
    monthlyBudgetEnabled: form.monthlyBudgetEnabled,
    monthlyBudgetUsd: clampMonthlyBudgetUsd(form.monthlyBudgetUsd),
    budgetWarningThresholdPercent: clampBudgetWarningThresholdPercent(
      form.budgetWarningThresholdPercent
    )
  };
}
