import { useCallback, useEffect } from 'react';
import { clampHistoryLimit, type AppSettings } from '../../../shared/settings';
import { useAppStore } from '../state/appStore';

export function useSettingsBootstrap(): void {
  const setSettings = useAppStore((s) => s.setSettings);
  const setHistory = useAppStore((s) => s.setHistory);
  const setMessage = useAppStore((s) => s.setMessage);

  useEffect(() => {
    void (async () => {
      try {
        const result = await window.wisper.getSettings();
        setSettings(result.settings, result.shortcutRegistered);
        const history = await window.wisper.getHistory();
        setHistory(history);

        if (!result.settings.apiKey) {
          setMessage('Enter an API key or set OPENAI_API_KEY, then start a recording.');
        }
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Unable to load settings.');
      }
    })();

    const unsubscribe = window.wisper.onSettingsChanged(() => {
      void (async () => {
        try {
          const result = await window.wisper.getSettings();
          setSettings(result.settings, result.shortcutRegistered);
          setMessage('Settings updated from tray.');
        } catch (error) {
          setMessage(error instanceof Error ? error.message : 'Unable to refresh settings.');
        }
      })();
    });

    return unsubscribe;
  }, [setHistory, setMessage, setSettings]);
}

export function useSaveSettings(): (settings: AppSettings) => Promise<void> {
  const setSettings = useAppStore((s) => s.setSettings);
  const setHistory = useAppStore((s) => s.setHistory);
  const markSettingsSaved = useAppStore((s) => s.markSettingsSaved);

  return useCallback(
    async (settings: AppSettings) => {
      const previousLimit = useAppStore.getState().settings.historyLimit;
      const result = await window.wisper.saveSettings(settings);
      setSettings(result.settings, result.shortcutRegistered);
      markSettingsSaved();

      if (result.settings.historyLimit !== previousLimit) {
        const history = await window.wisper.getHistory();
        setHistory(history);
      }
    },
    [markSettingsSaved, setHistory, setSettings]
  );
}

export function readSettingsFromForm(form: {
  apiKey: string;
  transcriptionModel: string;
  cleanupModel: string;
  shortcut: string;
  returnBehavior: 'copy' | 'autoPaste';
  historyLimit: string;
}): AppSettings {
  return {
    apiKey: form.apiKey.trim(),
    transcriptionModel: form.transcriptionModel.trim(),
    cleanupModel: form.cleanupModel.trim(),
    shortcut: form.shortcut.trim(),
    returnBehavior: form.returnBehavior,
    historyLimit: clampHistoryLimit(form.historyLimit)
  };
}
