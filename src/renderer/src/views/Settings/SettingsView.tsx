import { Check, CircleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CLEANUP_STYLES, CLEANUP_STYLE_LABELS, normalizeCleanupStyle } from '../../../../shared/dictation';
import {
  GROQ_CLEANUP_MODEL, SUPPORTED_CLEANUP_MODELS, SUPPORTED_TRANSCRIPTION_MODELS
} from '../../../../shared/modelRegistry';
import { canAutoPasteOnPlatform } from '../../../../shared/platform';
import {
  MAX_BUDGET_WARNING_THRESHOLD_PERCENT, MAX_HISTORY_LIMIT, MAX_MONTHLY_BUDGET_USD,
  MIN_BUDGET_WARNING_THRESHOLD_PERCENT, MIN_HISTORY_LIMIT, MIN_MONTHLY_BUDGET_USD,
  type AppSettings, type ReturnBehavior, type TranscriptionMode
} from '../../../../shared/settings';
import { ViewHeader } from '../../app/ViewHeader';
import { Button } from '../../components/Button/Button';
import { Field, PasswordField, SelectField } from '../../components/Field/Field';
import { Group, Row } from '../../components/Group/Group';
import { SegmentedControl } from '../../components/SegmentedControl/SegmentedControl';
import { Switch } from '../../components/Switch/Switch';
import { readSettingsFromForm, refreshHealthSummary, useSaveSettings } from '../../hooks/useSettings';
import { useAppStore } from '../../state/appStore';
import { GroqKeySettings } from './GroqKeySettings';
import { ShortcutRecorder } from './ShortcutRecorder';
import { VocabularySettings } from './VocabularySettings';
import './SettingsView.css';

function toSettingsForm(settings: AppSettings) {
  const { apiKey, transcriptionMode, transcriptionModel, cleanupModel, lastCleanupStyle,
    dictationShortcut, returnBehavior, monthlyBudgetEnabled } = settings;
  return {
    apiKey, transcriptionMode, transcriptionModel, cleanupModel, lastCleanupStyle,
    dictationShortcut, returnBehavior, monthlyBudgetEnabled,
    historyLimit: String(settings.historyLimit),
    monthlyBudgetUsd: String(settings.monthlyBudgetUsd),
    budgetWarningThresholdPercent: String(settings.budgetWarningThresholdPercent)
  };
}

export function SettingsView() {
  const settings = useAppStore((s) => s.settings);
  const shortcutRegistered = useAppStore((s) => s.dictationShortcutRegistered);
  const saveSettings = useSaveSettings();
  const canAutoPaste = canAutoPasteOnPlatform(window.saywright.platform);
  const [form, setForm] = useState(() => toSettingsForm(settings));
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<{ label: string; revision: number }>();
  const [keyMessage, setKeyMessage] = useState('');
  const [testingKey, setTestingKey] = useState(false);

  useEffect(() => setForm(toSettingsForm(settings)), [settings]);

  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(undefined), 2000);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  function showSaved(label: string): void {
    setFeedback((current) => ({ label, revision: (current?.revision ?? 0) + 1 }));
  }

  async function persist(nextForm: typeof form): Promise<void> {
    try {
      setError('');
      await saveSettings({ ...settings, ...readSettingsFromForm(nextForm, settings) });
      showSaved('Saved');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save settings.');
    }
  }

  function updateField<K extends keyof typeof form>(key: K, value: (typeof form)[K], save = false): void {
    const nextForm = { ...form, [key]: value };
    setForm(nextForm);
    if (save) void persist(nextForm);
  }

  function persistOnBlur(key: keyof typeof form): void {
    if (form[key] !== toSettingsForm(settings)[key]) void persist(form);
  }

  async function testOpenAIKey(): Promise<void> {
    setTestingKey(true);
    setKeyMessage('Testing the saved OpenAI key…');
    try {
      const result = await window.saywright.testApiKey();
      setKeyMessage(result.message);
      await refreshHealthSummary();
    } catch (testError) {
      setKeyMessage(testError instanceof Error ? testError.message : 'Unable to test the OpenAI key.');
    } finally {
      setTestingKey(false);
    }
  }

  return (
    <>
      <ViewHeader title="Settings" accessory={
        <span className="settings-view__feedback" role="status">
          {feedback && (
            <span className="settings-view__feedback-label" key={feedback.revision}>
              <Check size={14} aria-hidden="true" /> {feedback.label}
            </span>
          )}
        </span>
      } />
      <div className="view-panel settings-view">
        {error && <p className="settings-view__error" role="alert"><CircleAlert size={16} aria-hidden="true" /> {error}</p>}

        <Group title="Account">
          <Row
            label="OpenAI API key"
            htmlFor="openai-api-key"
            description="Stored locally for this prototype."
            stacked
            control={
              <div className="settings-key">
                <PasswordField
                  id="openai-api-key"
                  value={form.apiKey}
                  placeholder="sk-…"
                  onChange={(event) => {
                    setKeyMessage('');
                    updateField('apiKey', event.target.value);
                  }}
                  onBlur={() => persistOnBlur('apiKey')}
                  disabled={testingKey}
                />
                <div className="settings-key__actions">
                  <Button
                    size="small"
                    disabled={testingKey || !settings.apiKey || form.apiKey !== settings.apiKey}
                    onClick={() => void testOpenAIKey()}
                  >
                    Test key
                  </Button>
                  {settings.apiKey && <Button
                    size="small"
                    variant="destructive"
                    disabled={testingKey}
                    onClick={() => {
                      setKeyMessage('');
                      updateField('apiKey', '', true);
                    }}
                  >
                    Remove key
                  </Button>}
                </div>
                {keyMessage && <div className="text-footnote" role="status">{keyMessage}</div>}
              </div>
            }
          />
          <GroqKeySettings />
        </Group>

        <Group title="Models">
          <Row label="Transcription mode" htmlFor="transcription-mode" description={
            form.transcriptionMode === 'live'
              ? 'Streams audio while you speak. Uses the file model if streaming fails.'
              : 'Transcribes the recording after you stop.'
          } control={
            <SelectField id="transcription-mode" value={form.transcriptionMode}
              onChange={(event) => updateField('transcriptionMode', event.target.value as TranscriptionMode, true)}>
              <option value="live">Live (default)</option>
              <option value="file">File upload</option>
            </SelectField>
          } />
          <Row label={form.transcriptionMode === 'live' ? 'File fallback model' : 'Transcription model'} htmlFor="transcription-model" control={
            <SelectField id="transcription-model" value={form.transcriptionModel}
              onChange={(event) => updateField('transcriptionModel', event.target.value, true)}>
              {SUPPORTED_TRANSCRIPTION_MODELS.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
            </SelectField>
          } />
          <Row label="Cleanup model" htmlFor="cleanup-model" description={
            form.cleanupModel === GROQ_CLEANUP_MODEL
              ? 'Sends transcript text and relevant vocabulary hints to Groq.'
              : form.transcriptionMode === 'live' && form.cleanupModel === 'gpt-6-luna' ? 'Uses Fast mode with Live.' : null
          } control={
            <SelectField id="cleanup-model" value={form.cleanupModel}
              onChange={(event) => updateField('cleanupModel', event.target.value, true)}>
              {SUPPORTED_CLEANUP_MODELS.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
            </SelectField>
          } />
          <Row label="Cleanup style" htmlFor="cleanup-style" description="Applies to your next recording." control={
            <SelectField id="cleanup-style" value={form.lastCleanupStyle}
              onChange={(event) => updateField('lastCleanupStyle', normalizeCleanupStyle(event.target.value), true)}>
              {CLEANUP_STYLES.map((style) => <option key={style} value={style}>{CLEANUP_STYLE_LABELS[style]}</option>)}
            </SelectField>
          } />
        </Group>

        <Group title="Shortcut & delivery">
          <Row label="Dictation shortcut" description={
            shortcutRegistered ? 'Starts and stops recording.' : 'Unavailable. Choose another shortcut if needed.'
          } control={
            <ShortcutRecorder value={form.dictationShortcut} onChange={(value) => updateField('dictationShortcut', value, true)} />
          } />
          <Row label="Return behavior" description={!canAutoPaste && 'Auto-paste is unavailable on this platform.'} control={
            <SegmentedControl<ReturnBehavior>
              label="Return behavior"
              value={form.returnBehavior}
              options={[
                { value: 'copy', label: 'Copy' },
                { value: 'autoPaste', label: 'Auto-paste', disabled: !canAutoPaste }
              ]}
              onChange={(value) => updateField('returnBehavior', value, true)}
            />
          } />
        </Group>

        <Group title="Budget">
          <Row label="Enable monthly budget warnings" htmlFor="enable-budget" control={
            <Switch id="enable-budget" checked={form.monthlyBudgetEnabled}
              onChange={(event) => updateField('monthlyBudgetEnabled', event.target.checked, true)} />
          } />
          <Row label="Monthly budget" htmlFor="monthly-budget" description="USD. Recording stays available when you exceed the budget." control={
            <Field id="monthly-budget" className="settings-view__number" type="number"
              min={MIN_MONTHLY_BUDGET_USD} max={MAX_MONTHLY_BUDGET_USD} step={0.5} value={form.monthlyBudgetUsd}
              onChange={(event) => updateField('monthlyBudgetUsd', event.target.value)}
              onBlur={() => persistOnBlur('monthlyBudgetUsd')} />
          } />
          <Row label="Warning threshold" htmlFor="warning-threshold" description="Show a warning at this percentage of the budget." control={
            <Field id="warning-threshold" className="settings-view__number" type="number"
              min={MIN_BUDGET_WARNING_THRESHOLD_PERCENT} max={MAX_BUDGET_WARNING_THRESHOLD_PERCENT} step={1}
              value={form.budgetWarningThresholdPercent}
              onChange={(event) => updateField('budgetWarningThresholdPercent', event.target.value)}
              onBlur={() => persistOnBlur('budgetWarningThresholdPercent')} />
          } />
        </Group>

        <Group title="Storage">
          <Row label="History entries to keep" htmlFor="history-limit" description={
            `Cleaned text and estimated usage. Maximum ${MAX_HISTORY_LIMIT} entries.`
          } control={
            <Field id="history-limit" className="settings-view__number" type="number"
              min={MIN_HISTORY_LIMIT} max={MAX_HISTORY_LIMIT} step={1} value={form.historyLimit}
              onChange={(event) => updateField('historyLimit', event.target.value)}
              onBlur={() => persistOnBlur('historyLimit')} />
          } />
        </Group>

        <VocabularySettings setError={setError} setSavedLabel={showSaved} />
      </div>
    </>
  );
}
