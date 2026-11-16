import { shell, systemPreferences } from 'electron';
import OpenAI from 'openai';
import type { AppState } from './appState';
import type { HealthCheckResult, HealthSummary, PrivacyPaneTarget } from '../shared/health';
import { listHistory } from './historyStore';
import { getUsageSummary } from './usageStore';
import { canAutoPasteOnPlatform, isWindowsPlatform } from '../shared/platform';
import { GROQ_CLEANUP_MODEL, LIVE_TRANSCRIPTION_MODEL } from '../shared/modelRegistry';

type MediaAccessStatus = ReturnType<typeof systemPreferences.getMediaAccessStatus>;

export function getHealthSummary(state: AppState): HealthSummary {
  const checks = [
    apiKeyCheck(state),
    microphoneCheck(),
    shortcutCheck(state),
    autoPasteCheck(state),
    storageCheck(state)
  ];
  const requiredReady = checks
    .filter((check) => check.required)
    .every((check) => check.status === 'ready');
  const needsAttention = checks.some((check) => check.status === 'needsAttention');
  const unavailable = checks.some((check) => check.status === 'unavailable');
  const overallStatus = !requiredReady || needsAttention ? 'needsAttention' : unavailable ? 'unavailable' : 'ready';

  return {
    overallStatus,
    title: overallStatus === 'ready' ? 'Ready' : overallStatus === 'unavailable' ? 'Limited' : 'Needs attention',
    message: summaryMessage(overallStatus, requiredReady),
    checks,
    requiredReady
  };
}

export async function testApiKey(state: AppState): Promise<HealthCheckResult> {
  if (!state.settings.apiKey) {
    return apiKeyCheck(state);
  }

  try {
    const client = new OpenAI({ apiKey: state.settings.apiKey });
    const models = [state.settings.transcriptionModel];
    if (state.settings.cleanupModel !== GROQ_CLEANUP_MODEL) models.push(state.settings.cleanupModel);
    if (state.settings.transcriptionMode === 'live') models.unshift(LIVE_TRANSCRIPTION_MODEL);
    await Promise.all(models.map((model) => client.models.retrieve(model)));

    const result: HealthCheckResult = {
      id: 'apiKey',
      label: 'OpenAI API key',
      status: 'ready',
      message: 'API key is valid.',
      required: true,
      detail: `Verified access to ${models.join(', ')}.`,
      actions: [{ id: 'settings', label: 'Open settings' }]
    };
    state.apiKeyTestCache = {
      apiKey: state.settings.apiKey,
      cleanupModel: state.settings.cleanupModel,
      transcriptionMode: state.settings.transcriptionMode,
      transcriptionModel: state.settings.transcriptionModel,
      result
    };

    return result;
  } catch (error) {
    const result: HealthCheckResult = {
      id: 'apiKey',
      label: 'OpenAI API key',
      status: 'needsAttention',
      message: 'API key test failed.',
      required: true,
      detail: error instanceof Error ? error.message : 'OpenAI rejected the saved API key.',
      actions: [
        { id: 'testApiKey', label: 'Test key' },
        { id: 'settings', label: 'Open settings' }
      ]
    };
    state.apiKeyTestCache = {
      apiKey: state.settings.apiKey,
      cleanupModel: state.settings.cleanupModel,
      transcriptionMode: state.settings.transcriptionMode,
      transcriptionModel: state.settings.transcriptionModel,
      result
    };

    return result;
  }
}

export async function requestMicrophoneAccess(): Promise<HealthCheckResult> {
  if (process.platform === 'darwin') {
    await systemPreferences.askForMediaAccess('microphone');
  }

  return microphoneCheck();
}

export function promptAccessibilityAccess(): HealthCheckResult {
  if (process.platform === 'darwin') {
    systemPreferences.isTrustedAccessibilityClient(true);
  }

  return autoPastePermissionCheck();
}

export async function openPrivacyPane(target: PrivacyPaneTarget): Promise<void> {
  if (process.platform === 'darwin') {
    const pane =
      target === 'microphone'
        ? 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone'
        : 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility';
    await shell.openExternal(pane);
    return;
  }

  if (isWindowsPlatform(process.platform) && target === 'microphone') {
    await shell.openExternal('ms-settings:privacy-microphone');
  }
}

function apiKeyCheck(state: AppState): HealthCheckResult {
  const ready = Boolean(state.settings.apiKey);

  if (
    ready &&
    state.apiKeyTestCache?.apiKey === state.settings.apiKey &&
    state.apiKeyTestCache.cleanupModel === state.settings.cleanupModel &&
    state.apiKeyTestCache.transcriptionMode === state.settings.transcriptionMode &&
    state.apiKeyTestCache.transcriptionModel === state.settings.transcriptionModel
  ) {
    return state.apiKeyTestCache.result;
  }

  return {
    id: 'apiKey',
    label: 'OpenAI API key',
    status: ready ? 'ready' : 'needsAttention',
    message: ready ? 'API key is saved.' : 'Add an API key before recording.',
    required: true,
    detail: ready ? 'Use Test key to verify access when needed.' : 'Saywright sends audio and cleanup requests using this key.',
    actions: ready
      ? [
          { id: 'testApiKey', label: 'Test key' },
          { id: 'settings', label: 'Open settings' }
        ]
      : [{ id: 'settings', label: 'Open settings' }]
  };
}

function microphoneCheck(): HealthCheckResult {
  const status = readMicrophoneStatus();

  if (status === 'granted') {
    return {
      id: 'microphone',
      label: 'Microphone',
      status: 'ready',
      message: 'Microphone access is granted.',
      required: true,
      detail: 'Recording can start from the shortcut or Dictate tab.',
      actions: []
    };
  }

  if (isWindowsPlatform(process.platform) && (status === 'unknown' || status === 'not-determined')) {
    return {
      id: 'microphone',
      label: 'Microphone',
      status: 'ready',
      message: 'Microphone access will be requested when recording starts.',
      required: true,
      detail: 'Windows manages microphone permission at recording time.',
      actions: [{ id: 'openMicrophoneSettings', label: 'Open settings' }]
    };
  }

  return {
    id: 'microphone',
    label: 'Microphone',
    status: 'needsAttention',
    message: microphoneMessage(status),
    required: true,
    detail: `Current permission status: ${status}.`,
    actions: [
      { id: 'requestMicrophone', label: 'Request access' },
      { id: 'openMicrophoneSettings', label: 'Open settings' }
    ]
  };
}

function shortcutCheck(state: AppState): HealthCheckResult {
  const ready = state.dictationShortcutRegistered;
  const shortcut = state.settings.dictationShortcut;

  return {
    id: 'shortcut',
    label: 'Global shortcut',
    status: ready ? 'ready' : 'needsAttention',
    message: ready ? 'Shortcut is registered.' : 'Dictation shortcut is unavailable.',
    required: true,
    detail: ready
      ? `${shortcut} is ready.`
      : 'Choose another shortcut if this one is already used by another app.',
    actions: [{ id: 'settings', label: 'Open settings' }]
  };
}

function autoPasteCheck(state: AppState): HealthCheckResult {
  if (state.settings.returnBehavior !== 'autoPaste') {
    return {
      id: 'autoPaste',
      label: 'Auto-paste',
      status: 'ready',
      message: 'Copy only is selected.',
      required: false,
      detail: 'Auto-paste permission is not required unless Auto-paste is enabled.',
      actions: [{ id: 'settings', label: 'Open settings' }]
    };
  }

  if (canAutoPasteOnPlatform(process.platform)) {
    return autoPastePermissionCheck();
  }

  return autoPasteUnavailableCheck();
}

function autoPasteUnavailableCheck(): HealthCheckResult {
  return {
    id: 'autoPaste',
    label: 'Auto-paste',
    status: 'unavailable',
    message: 'Auto-paste is unavailable on this platform.',
    required: false,
    detail: 'Saywright will copy cleaned text instead.',
    actions: [{ id: 'settings', label: 'Open settings' }]
  };
}

function autoPastePermissionCheck(): HealthCheckResult {
  if (!canAutoPasteOnPlatform(process.platform)) {
    return autoPasteUnavailableCheck();
  }

  if (isWindowsPlatform(process.platform)) {
    return {
      id: 'autoPaste',
      label: 'Auto-paste',
      status: 'ready',
      message: 'Windows auto-paste is enabled.',
      required: false,
      detail: 'Saywright copies first, then simulates Ctrl+V in the active app.',
      actions: []
    };
  }

  const trusted = systemPreferences.isTrustedAccessibilityClient(false);

  return {
    id: 'autoPaste',
    label: 'Auto-paste',
    status: trusted ? 'ready' : 'needsAttention',
    message: trusted ? 'Accessibility permission is granted.' : 'Accessibility permission is needed for Auto-paste.',
    required: false,
    detail: trusted ? 'Saywright can simulate paste after cleanup.' : 'Cleaned text will still be copied if paste fails.',
    actions: trusted
      ? []
      : [
          { id: 'promptAccessibility', label: 'Prompt permission' },
          { id: 'openAccessibilitySettings', label: 'Open settings' }
        ]
  };
}

function storageCheck(state: AppState): HealthCheckResult {
  try {
    listHistory(state.settings.historyLimit);
    getUsageSummary();

    return {
      id: 'storage',
      label: 'Storage',
      status: 'ready',
      message: 'History and usage storage are available.',
      required: true,
      detail: `Keeping up to ${state.settings.historyLimit} entries.`,
      actions: []
    };
  } catch (error) {
    return {
      id: 'storage',
      label: 'Storage',
      status: 'needsAttention',
      message: 'Storage is not available.',
      required: true,
      detail: error instanceof Error ? error.message : 'SQLite failed to respond.',
      actions: []
    };
  }
}

function readMicrophoneStatus(): MediaAccessStatus {
  try {
    return systemPreferences.getMediaAccessStatus('microphone');
  } catch {
    return 'unknown';
  }
}

function microphoneMessage(status: MediaAccessStatus): string {
  switch (status) {
    case 'not-determined':
      return 'Microphone access has not been requested yet.';
    case 'denied':
      return 'Microphone access is denied.';
    case 'restricted':
      return 'Microphone access is restricted.';
    default:
      return 'Microphone access needs attention.';
  }
}

function summaryMessage(status: HealthSummary['overallStatus'], requiredReady: boolean): string {
  if (status === 'ready') {
    return 'Saywright is ready to record, clean, and return text.';
  }

  if (!requiredReady) {
    return 'Complete the required setup items before relying on dictation.';
  }

  return 'Core dictation is ready, but one optional feature needs attention.';
}
