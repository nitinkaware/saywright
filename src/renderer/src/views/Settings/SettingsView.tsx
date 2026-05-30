import { useEffect, useState } from 'react';
import { MAX_HISTORY_LIMIT, MIN_HISTORY_LIMIT } from '../../../../shared/settings';
import type { ReturnBehavior } from '../../../../shared/settings';
import { readSettingsFromForm, useSaveSettings } from '../../hooks/useSettings';
import { useAppStore } from '../../state/appStore';
import { SegmentedControl } from './SegmentedControl';
import { ShortcutRecorder } from './ShortcutRecorder';
import './SettingsView.css';

function formatSavedAt(timestamp: number | null): string {
  if (!timestamp) {
    return '';
  }

  const seconds = Math.max(1, Math.floor((Date.now() - timestamp) / 1000));

  if (seconds < 60) {
    return `saved · ${seconds}s ago`;
  }

  const minutes = Math.floor(seconds / 60);
  return `saved · ${minutes}m ago`;
}

export function SettingsView() {
  const settings = useAppStore((s) => s.settings);
  const settingsSavedAt = useAppStore((s) => s.settingsSavedAt);
  const saveSettings = useSaveSettings();

  const [form, setForm] = useState({
    apiKey: settings.apiKey,
    transcriptionModel: settings.transcriptionModel,
    cleanupModel: settings.cleanupModel,
    shortcut: settings.shortcut,
    returnBehavior: settings.returnBehavior,
    historyLimit: String(settings.historyLimit)
  });
  const [error, setError] = useState('');
  const [savedLabel, setSavedLabel] = useState('');

  useEffect(() => {
    setForm({
      apiKey: settings.apiKey,
      transcriptionModel: settings.transcriptionModel,
      cleanupModel: settings.cleanupModel,
      shortcut: settings.shortcut,
      returnBehavior: settings.returnBehavior,
      historyLimit: String(settings.historyLimit)
    });
  }, [settings]);

  useEffect(() => {
    if (!settingsSavedAt) {
      return;
    }

    setSavedLabel(formatSavedAt(settingsSavedAt));
    const interval = window.setInterval(() => {
      setSavedLabel(formatSavedAt(settingsSavedAt));
    }, 5000);

    return () => window.clearInterval(interval);
  }, [settingsSavedAt]);

  const persist = async (nextForm: typeof form): Promise<void> => {
    try {
      setError('');
      const payload = readSettingsFromForm(nextForm);
      await saveSettings(payload);
      setSavedLabel(formatSavedAt(Date.now()));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save settings.');
    }
  };

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]): void => {
    const nextForm = { ...form, [key]: value };
    setForm(nextForm);
  };

  const handleBlur = (): void => {
    void persist(form);
  };

  return (
    <div className="view-panel settings-view">
      <header className="settings-view__header">
        <h1 className="settings-view__title">Settings</h1>
        <p className="settings-view__saved mono-micro">{savedLabel || error}</p>
      </header>

      <section className="settings-section">
        <h2 className="settings-section__label mono-micro">01 · account</h2>
        <label className="settings-field">
          <span>OpenAI API key</span>
          <input
            className="hairline-input"
            type="password"
            autoComplete="off"
            value={form.apiKey}
            placeholder="sk-..."
            onChange={(event) => updateField('apiKey', event.target.value)}
            onBlur={handleBlur}
          />
          <small>Stored locally for this prototype.</small>
        </label>
      </section>

      <section className="settings-section">
        <h2 className="settings-section__label mono-micro">02 · models</h2>
        <label className="settings-field">
          <span>Transcription model</span>
          <input
            className="hairline-input"
            value={form.transcriptionModel}
            onChange={(event) => updateField('transcriptionModel', event.target.value)}
            onBlur={handleBlur}
          />
        </label>
        <label className="settings-field">
          <span>Cleanup model</span>
          <input
            className="hairline-input"
            value={form.cleanupModel}
            onChange={(event) => updateField('cleanupModel', event.target.value)}
            onBlur={handleBlur}
          />
        </label>
      </section>

      <section className="settings-section">
        <h2 className="settings-section__label mono-micro">03 · shortcut & delivery</h2>
        <div className="settings-field">
          <span>Global shortcut</span>
          <ShortcutRecorder
            value={form.shortcut}
            onChange={(shortcut) => {
              const nextForm = { ...form, shortcut };
              setForm(nextForm);
              void persist(nextForm);
            }}
          />
        </div>
        <div className="settings-field">
          <span>Return behavior</span>
          <SegmentedControl<ReturnBehavior>
            value={form.returnBehavior}
            options={[
              { value: 'copy', label: 'copy' },
              { value: 'autoPaste', label: 'auto-paste' }
            ]}
            onChange={(returnBehavior) => {
              const nextForm = { ...form, returnBehavior };
              setForm(nextForm);
              void persist(nextForm);
            }}
          />
        </div>
      </section>

      <section className="settings-section">
        <h2 className="settings-section__label mono-micro">04 · storage</h2>
        <label className="settings-field">
          <span>History entries to keep</span>
          <input
            className="hairline-input"
            type="number"
            min={MIN_HISTORY_LIMIT}
            max={MAX_HISTORY_LIMIT}
            step={1}
            value={form.historyLimit}
            onChange={(event) => updateField('historyLimit', event.target.value)}
            onBlur={handleBlur}
          />
          <small>Cleaned text only. Maximum {MAX_HISTORY_LIMIT} entries.</small>
        </label>
      </section>
    </div>
  );
}
