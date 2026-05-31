import { useEffect, useState } from 'react';
import {
  MAX_BUDGET_WARNING_THRESHOLD_PERCENT,
  MAX_HISTORY_LIMIT,
  MAX_MONTHLY_BUDGET_USD,
  MIN_BUDGET_WARNING_THRESHOLD_PERCENT,
  MIN_HISTORY_LIMIT,
  MIN_MONTHLY_BUDGET_USD
} from '../../../../shared/settings';
import {
  SUPPORTED_CLEANUP_MODELS,
  SUPPORTED_TRANSCRIPTION_MODELS
} from '../../../../shared/modelRegistry';
import { canAutoPasteOnPlatform } from '../../../../shared/platform';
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
  const canAutoPaste = canAutoPasteOnPlatform(window.wisper.platform);

  const [form, setForm] = useState({
    apiKey: settings.apiKey,
    transcriptionModel: settings.transcriptionModel,
    cleanupModel: settings.cleanupModel,
    shortcut: settings.shortcut,
    returnBehavior: settings.returnBehavior,
    historyLimit: String(settings.historyLimit),
    monthlyBudgetEnabled: settings.monthlyBudgetEnabled,
    monthlyBudgetUsd: String(settings.monthlyBudgetUsd),
    budgetWarningThresholdPercent: String(settings.budgetWarningThresholdPercent)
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
      historyLimit: String(settings.historyLimit),
      monthlyBudgetEnabled: settings.monthlyBudgetEnabled,
      monthlyBudgetUsd: String(settings.monthlyBudgetUsd),
      budgetWarningThresholdPercent: String(settings.budgetWarningThresholdPercent)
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
      const payload = { ...settings, ...readSettingsFromForm(nextForm) };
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
        <p className="settings-view__saved mono-micro">{error || savedLabel}</p>
      </header>

      <section className="settings-section">
        <h2 className="settings-section__label">Account</h2>
        <div className="settings-group">
          <label className="settings-row">
            <span className="settings-row__label">
              OpenAI API key
              <small>Stored locally for this prototype.</small>
            </span>
            <input
              className="settings-input"
              type="password"
              autoComplete="off"
              value={form.apiKey}
              placeholder="sk-..."
              onChange={(event) => updateField('apiKey', event.target.value)}
              onBlur={handleBlur}
            />
          </label>
        </div>
      </section>

      <section className="settings-section">
        <h2 className="settings-section__label">Models</h2>
        <div className="settings-group settings-group--split">
          <label className="settings-row">
            <span className="settings-row__label">Transcription model</span>
            <select
              className="settings-input settings-input--select"
              value={form.transcriptionModel}
              onChange={(event) => {
                const nextForm = { ...form, transcriptionModel: event.target.value };
                setForm(nextForm);
                void persist(nextForm);
              }}
            >
              {SUPPORTED_TRANSCRIPTION_MODELS.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </select>
          </label>
          <label className="settings-row">
            <span className="settings-row__label">Cleanup model</span>
            <select
              className="settings-input settings-input--select"
              value={form.cleanupModel}
              onChange={(event) => {
                const nextForm = { ...form, cleanupModel: event.target.value };
                setForm(nextForm);
                void persist(nextForm);
              }}
            >
              {SUPPORTED_CLEANUP_MODELS.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="settings-section">
        <h2 className="settings-section__label">Shortcut & delivery</h2>
        <div className="settings-group settings-group--split">
          <div className="settings-row">
            <span className="settings-row__label">Global shortcut</span>
            <ShortcutRecorder
              value={form.shortcut}
              platform={window.wisper.platform}
              onChange={(shortcut) => {
                const nextForm = { ...form, shortcut };
                setForm(nextForm);
                void persist(nextForm);
              }}
            />
          </div>
          <div className="settings-row">
            <span className="settings-row__label">
              Return behavior
              {!canAutoPaste ? <small>Auto-paste is unavailable on this platform.</small> : null}
            </span>
            <SegmentedControl<ReturnBehavior>
              value={form.returnBehavior}
              options={[
                { value: 'copy', label: 'copy' },
                {
                  value: 'autoPaste',
                  label: 'auto-paste',
                  disabled: !canAutoPaste,
                  title: canAutoPaste ? undefined : 'Auto-paste is unavailable on this platform.'
                }
              ]}
              onChange={(returnBehavior) => {
                const nextForm = { ...form, returnBehavior };
                setForm(nextForm);
                void persist(nextForm);
              }}
            />
          </div>
        </div>
      </section>

      <section className="settings-section">
        <h2 className="settings-section__label">Budget</h2>
        <div className="settings-group">
          <label className="settings-row settings-row--check">
            <input
              type="checkbox"
              checked={form.monthlyBudgetEnabled}
              onChange={(event) => {
                const nextForm = { ...form, monthlyBudgetEnabled: event.target.checked };
                setForm(nextForm);
                void persist(nextForm);
              }}
            />
            <span>Enable monthly budget warnings</span>
          </label>
        </div>
        <div className="settings-group settings-group--split">
          <label className="settings-row">
            <span className="settings-row__label">
              Monthly budget
              <small>USD. Wisper warns only; recording is never blocked.</small>
            </span>
            <input
              className="settings-input"
              type="number"
              min={MIN_MONTHLY_BUDGET_USD}
              max={MAX_MONTHLY_BUDGET_USD}
              step={0.5}
              value={form.monthlyBudgetUsd}
              onChange={(event) => updateField('monthlyBudgetUsd', event.target.value)}
              onBlur={handleBlur}
            />
          </label>
          <label className="settings-row">
            <span className="settings-row__label">
              Warning threshold
              <small>Show a warning when estimated usage reaches this percentage.</small>
            </span>
            <input
              className="settings-input"
              type="number"
              min={MIN_BUDGET_WARNING_THRESHOLD_PERCENT}
              max={MAX_BUDGET_WARNING_THRESHOLD_PERCENT}
              step={1}
              value={form.budgetWarningThresholdPercent}
              onChange={(event) => updateField('budgetWarningThresholdPercent', event.target.value)}
              onBlur={handleBlur}
            />
          </label>
        </div>
      </section>

      <section className="settings-section">
        <h2 className="settings-section__label">Storage</h2>
        <div className="settings-group">
          <label className="settings-row">
            <span className="settings-row__label">
              History entries to keep
              <small>Cleaned text and estimated usage. Maximum {MAX_HISTORY_LIMIT} entries.</small>
            </span>
            <input
              className="settings-input"
              type="number"
              min={MIN_HISTORY_LIMIT}
              max={MAX_HISTORY_LIMIT}
              step={1}
              value={form.historyLimit}
              onChange={(event) => updateField('historyLimit', event.target.value)}
              onBlur={handleBlur}
            />
          </label>
        </div>
      </section>
    </div>
  );
}
