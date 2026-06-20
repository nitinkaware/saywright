import { useEffect, useState } from 'react';
import {
  buildVocabularyGeneratorPrompt,
  createVocabularyEntry,
  formatSpokenLikeInput,
  parseSpokenLikeInput,
  type VocabularyEntry
} from '../../../../shared/vocabulary';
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
  const vocabulary = useAppStore((s) => s.vocabulary);
  const cleanupShortcutRegistered = useAppStore((s) => s.cleanupShortcutRegistered);
  const settingsSavedAt = useAppStore((s) => s.settingsSavedAt);
  const setVocabulary = useAppStore((s) => s.setVocabulary);
  const saveSettings = useSaveSettings();
  const canAutoPaste = canAutoPasteOnPlatform(window.wisper.platform);

  const [form, setForm] = useState({
    apiKey: settings.apiKey,
    transcriptionModel: settings.transcriptionModel,
    cleanupModel: settings.cleanupModel,
    cleanupShortcuts: { ...settings.cleanupShortcuts },
    returnBehavior: settings.returnBehavior,
    historyLimit: String(settings.historyLimit),
    monthlyBudgetEnabled: settings.monthlyBudgetEnabled,
    monthlyBudgetUsd: String(settings.monthlyBudgetUsd),
    budgetWarningThresholdPercent: String(settings.budgetWarningThresholdPercent)
  });
  const [vocabularyForm, setVocabularyForm] = useState<VocabularyEntry[]>(vocabulary);
  const [spokenLikeDrafts, setSpokenLikeDrafts] = useState<Record<string, string>>({});
  const [importText, setImportText] = useState('');
  const [exportText, setExportText] = useState('');
  const [error, setError] = useState('');
  const [savedLabel, setSavedLabel] = useState('');

  useEffect(() => {
    setForm({
      apiKey: settings.apiKey,
      transcriptionModel: settings.transcriptionModel,
      cleanupModel: settings.cleanupModel,
      cleanupShortcuts: { ...settings.cleanupShortcuts },
      returnBehavior: settings.returnBehavior,
      historyLimit: String(settings.historyLimit),
      monthlyBudgetEnabled: settings.monthlyBudgetEnabled,
      monthlyBudgetUsd: String(settings.monthlyBudgetUsd),
      budgetWarningThresholdPercent: String(settings.budgetWarningThresholdPercent)
    });
  }, [settings]);

  useEffect(() => {
    setVocabularyForm(vocabulary);
    setSpokenLikeDrafts(
      Object.fromEntries(
        vocabulary.map((entry) => [entry.id, formatSpokenLikeInput(entry.spokenLike)])
      )
    );
  }, [vocabulary]);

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

  const updateCleanupShortcut = (
    style: keyof typeof form.cleanupShortcuts,
    shortcut: string
  ): void => {
    const nextForm = {
      ...form,
      cleanupShortcuts: {
        ...form.cleanupShortcuts,
        [style]: shortcut
      }
    };
    setForm(nextForm);
    void persist(nextForm);
  };

  const handleBlur = (): void => {
    void persist(form);
  };

  const persistVocabulary = async (entries: VocabularyEntry[]): Promise<void> => {
    try {
      setError('');
      const savedVocabulary = await window.wisper.saveVocabulary(entries);
      setVocabulary(savedVocabulary);
      setSavedLabel(formatSavedAt(Date.now()));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save vocabulary.');
    }
  };

  const updateVocabularyEntry = <K extends keyof VocabularyEntry>(
    id: string,
    key: K,
    value: VocabularyEntry[K]
  ): VocabularyEntry[] => {
    const updatedAt = new Date().toISOString();
    const nextVocabulary = vocabularyForm.map((entry) =>
      entry.id === id ? { ...entry, [key]: value, updatedAt } : entry
    );
    setVocabularyForm(nextVocabulary);
    return nextVocabulary;
  };

  const persistVocabularyField = <K extends keyof VocabularyEntry>(
    id: string,
    key: K,
    value: VocabularyEntry[K]
  ): void => {
    const nextVocabulary = updateVocabularyEntry(id, key, value);
    void persistVocabulary(nextVocabulary);
  };

  const handleAddVocabulary = (): void => {
    const nextEntry = createVocabularyEntry({ term: 'New term', context: '' });
    const nextVocabulary = [...vocabularyForm, nextEntry];
    setVocabularyForm(nextVocabulary);
    setSpokenLikeDrafts((drafts) => ({ ...drafts, [nextEntry.id]: '' }));
    void persistVocabulary(nextVocabulary);
  };

  const handleDeleteVocabulary = (id: string): void => {
    const nextVocabulary = vocabularyForm.filter((entry) => entry.id !== id);
    setVocabularyForm(nextVocabulary);
    setSpokenLikeDrafts((drafts) => {
      const nextDrafts = { ...drafts };
      delete nextDrafts[id];
      return nextDrafts;
    });
    void persistVocabulary(nextVocabulary);
  };

  const handleImportVocabulary = async (): Promise<void> => {
    try {
      setError('');
      const importedVocabulary = await window.wisper.importVocabularyJson(importText);
      setVocabulary(importedVocabulary);
      setVocabularyForm(importedVocabulary);
      setImportText('');
      setExportText('');
      setSavedLabel(formatSavedAt(Date.now()));
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Unable to import vocabulary.');
    }
  };

  const handleExportVocabulary = async (): Promise<void> => {
    try {
      setError('');
      const exportedVocabulary = await window.wisper.exportVocabularyJson();
      setExportText(exportedVocabulary);
      await window.wisper.writeClipboard(exportedVocabulary);
      setSavedLabel('exported · copied');
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Unable to export vocabulary.');
    }
  };

  const handleCopyVocabularyPrompt = async (): Promise<void> => {
    try {
      setError('');
      await window.wisper.writeClipboard(buildVocabularyGeneratorPrompt());
      setSavedLabel('prompt · copied');
    } catch (copyError) {
      setError(copyError instanceof Error ? copyError.message : 'Unable to copy vocabulary prompt.');
    }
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
            <span className="settings-row__label">
              Default shortcut
              <small>Uses Wisper's conservative cleanup.</small>
            </span>
            <ShortcutRecorder
              value={form.cleanupShortcuts.default}
              platform={window.wisper.platform}
              onChange={(shortcut) => updateCleanupShortcut('default', shortcut)}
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
        <div className="settings-group settings-group--split">
          <div className="settings-row">
            <span className="settings-row__label">
              Clear shortcut
              <small>
                {cleanupShortcutRegistered.clear
                  ? 'Reshapes rough speech into clearer writing.'
                  : 'Unavailable. Choose another shortcut if needed.'}
              </small>
            </span>
            <ShortcutRecorder
              value={form.cleanupShortcuts.clear}
              platform={window.wisper.platform}
              onChange={(shortcut) => updateCleanupShortcut('clear', shortcut)}
            />
          </div>
          <div className="settings-row">
            <span className="settings-row__label">
              Polished shortcut
              <small>
                {cleanupShortcutRegistered.polished
                  ? 'Makes dictation sound ready to send.'
                  : 'Unavailable. Choose another shortcut if needed.'}
              </small>
            </span>
            <ShortcutRecorder
              value={form.cleanupShortcuts.polished}
              platform={window.wisper.platform}
              onChange={(shortcut) => updateCleanupShortcut('polished', shortcut)}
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

      <section className="settings-section">
        <div className="settings-section__heading">
          <h2 className="settings-section__label">Vocabulary</h2>
          <span className="settings-section__actions">
            <button
              type="button"
              className="ghost-button"
              onClick={() => void handleCopyVocabularyPrompt()}
            >
              copy AI prompt
            </button>
            <button
              type="button"
              className="ghost-button ghost-button--accent"
              onClick={handleAddVocabulary}
            >
              add
            </button>
          </span>
        </div>
        <div className="settings-group vocabulary-group">
          {vocabularyForm.length ? (
            vocabularyForm.map((entry) => (
              <div className="vocabulary-entry" key={entry.id}>
                <label className="settings-row settings-row--check vocabulary-entry__toggle">
                  <input
                    type="checkbox"
                    checked={entry.enabled}
                    onChange={(event) => {
                      const nextVocabulary = updateVocabularyEntry(
                        entry.id,
                        'enabled',
                        event.target.checked
                      );
                      void persistVocabulary(nextVocabulary);
                    }}
                  />
                  <span>Enabled</span>
                </label>
                <label className="settings-row settings-row--stacked">
                  <span className="settings-row__label">Term</span>
                  <input
                    className="settings-input"
                    value={entry.term}
                    onChange={(event) =>
                      updateVocabularyEntry(entry.id, 'term', event.target.value)
                    }
                    onBlur={(event) =>
                      persistVocabularyField(entry.id, 'term', event.target.value)
                    }
                  />
                </label>
                <label className="settings-row settings-row--stacked">
                  <span className="settings-row__label">Heard as</span>
                  <input
                    className="settings-input"
                    value={spokenLikeDrafts[entry.id] ?? ''}
                    onChange={(event) =>
                      setSpokenLikeDrafts((drafts) => ({
                        ...drafts,
                        [entry.id]: event.target.value
                      }))
                    }
                    onBlur={(event) =>
                      persistVocabularyField(
                        entry.id,
                        'spokenLike',
                        parseSpokenLikeInput(event.target.value)
                      )
                    }
                  />
                </label>
                <label className="settings-row settings-row--stacked vocabulary-entry__context">
                  <span className="settings-row__label">Context</span>
                  <textarea
                    className="settings-input settings-input--textarea"
                    value={entry.context}
                    rows={3}
                    onChange={(event) =>
                      updateVocabularyEntry(entry.id, 'context', event.target.value)
                    }
                    onBlur={(event) =>
                      persistVocabularyField(entry.id, 'context', event.target.value)
                    }
                  />
                </label>
                <div className="vocabulary-entry__actions">
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => handleDeleteVocabulary(entry.id)}
                  >
                    delete
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="vocabulary-empty mono-micro">no vocabulary terms yet</p>
          )}
        </div>
        <div className="settings-group vocabulary-io">
          <label className="settings-row settings-row--stacked">
            <span className="settings-row__label">Import JSON</span>
            <textarea
              className="settings-input settings-input--textarea"
              value={importText}
              rows={5}
              onChange={(event) => setImportText(event.target.value)}
            />
          </label>
          <div className="vocabulary-io__actions">
            <button
              type="button"
              className="ghost-button ghost-button--accent"
              disabled={!importText.trim()}
              onClick={() => void handleImportVocabulary()}
            >
              import
            </button>
            <button
              type="button"
              className="ghost-button"
              onClick={() => void handleExportVocabulary()}
            >
              export
            </button>
          </div>
          {exportText ? (
            <label className="settings-row settings-row--stacked">
              <span className="settings-row__label">Export JSON</span>
              <textarea
                className="settings-input settings-input--textarea"
                value={exportText}
                rows={5}
                readOnly
              />
            </label>
          ) : null}
        </div>
      </section>
    </div>
  );
}
