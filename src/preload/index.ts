import { contextBridge, ipcRenderer } from 'electron';
import {
  normalizeCleanupStyle,
  type CleanupStyle,
  type DictationRunInput,
  type DictationRunResult
} from '../shared/dictation';
import type { ActiveProcessingPhase } from '../shared/overlay';
import type { DictationHistoryEntry } from '../shared/history';
import type { AppSettings, SaveSettingsResult } from '../shared/settings';
import type { OverlayState } from '../shared/overlay';
import type { UsageSummary } from '../shared/usage';
import type { HealthCheckResult, HealthSummary, PrivacyPaneTarget } from '../shared/health';
import type { DictationRecoveryRun } from '../shared/recovery';
import type { VocabularyEntry } from '../shared/vocabulary';

export interface SaywrightApi {
  platform: NodeJS.Platform;
  beginLiveTranscription: () => Promise<string | null>;
  appendLiveAudio: (id: string, audio: ArrayBuffer) => void;
  discardLiveTranscription: (id: string) => void;
  getSettings: () => Promise<SaveSettingsResult>;
  patchLastCleanupStyle: (cleanupStyle: CleanupStyle) => Promise<SaveSettingsResult>;
  saveSettings: (settings: AppSettings) => Promise<SaveSettingsResult>;
  hasGroqApiKey: () => Promise<boolean>;
  saveGroqApiKey: (key: string | null) => Promise<boolean>;
  testGroqApiKey: () => Promise<void>;
  runDictation: (input: DictationRunInput) => Promise<DictationRunResult>;
  getHistory: () => Promise<DictationHistoryEntry[]>;
  deleteHistoryEntry: (id: number) => Promise<DictationHistoryEntry[]>;
  getRecoveryRuns: () => Promise<DictationRecoveryRun[]>;
  retryRecoveryRun: (id: string) => Promise<DictationRunResult>;
  deleteRecoveryRun: (id: string) => Promise<DictationRecoveryRun[]>;
  getVocabulary: () => Promise<VocabularyEntry[]>;
  saveVocabulary: (entries: VocabularyEntry[]) => Promise<VocabularyEntry[]>;
  importVocabularyJson: (json: string) => Promise<VocabularyEntry[]>;
  exportVocabularyJson: () => Promise<string>;
  getUsageSummary: () => Promise<UsageSummary>;
  getHealthSummary: () => Promise<HealthSummary>;
  testApiKey: () => Promise<HealthCheckResult>;
  requestMicrophone: () => Promise<HealthCheckResult>;
  promptAccessibility: () => Promise<HealthCheckResult>;
  openPrivacyPane: (target: PrivacyPaneTarget) => Promise<void>;
  writeClipboard: (text: string) => Promise<boolean>;
  updateOverlay: (state: OverlayState) => void;
  hideOverlay: () => void;
  cancelFromOverlay: () => void;
  setCleanupStyleFromOverlay: (cleanupStyle: CleanupStyle) => void;
  onToggleFromShortcut: (callback: () => void) => () => void;
  onCancelFromOverlay: (callback: () => void) => () => void;
  onSetCleanupStyleFromOverlay: (callback: (cleanupStyle: CleanupStyle) => void) => () => void;
  onOverlayState: (callback: (state: OverlayState) => void) => () => void;
  onDictationPhase: (callback: (phase: ActiveProcessingPhase) => void) => () => void;
  onSettingsChanged: (callback: (result: SaveSettingsResult) => void) => () => void;
}

const api: SaywrightApi = {
  platform: process.platform,
  beginLiveTranscription: () => ipcRenderer.invoke('dictation:live-begin'),
  appendLiveAudio: (id, audio) => ipcRenderer.send('dictation:live-audio', id, audio),
  discardLiveTranscription: (id) => ipcRenderer.send('dictation:live-discard', id),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  hasGroqApiKey: () => ipcRenderer.invoke('settings:groq-key-status'),
  saveGroqApiKey: (key) => ipcRenderer.invoke('settings:save-groq-key', key),
  testGroqApiKey: () => ipcRenderer.invoke('settings:test-groq-key'),
  patchLastCleanupStyle: (cleanupStyle) =>
    ipcRenderer.invoke('settings:patch-last-cleanup-style', cleanupStyle),
  runDictation: (input) => ipcRenderer.invoke('dictation:run', input),
  getHistory: () => ipcRenderer.invoke('history:list'),
  deleteHistoryEntry: (id) => ipcRenderer.invoke('history:delete', id),
  getRecoveryRuns: () => ipcRenderer.invoke('recovery:list'),
  retryRecoveryRun: (id) => ipcRenderer.invoke('recovery:retry', id),
  deleteRecoveryRun: (id) => ipcRenderer.invoke('recovery:delete', id),
  getVocabulary: () => ipcRenderer.invoke('vocabulary:list'),
  saveVocabulary: (entries) => ipcRenderer.invoke('vocabulary:save', entries),
  importVocabularyJson: (json) => ipcRenderer.invoke('vocabulary:import-json', json),
  exportVocabularyJson: () => ipcRenderer.invoke('vocabulary:export-json'),
  getUsageSummary: () => ipcRenderer.invoke('usage:summary'),
  getHealthSummary: () => ipcRenderer.invoke('health:get-summary'),
  testApiKey: () => ipcRenderer.invoke('health:test-api-key'),
  requestMicrophone: () => ipcRenderer.invoke('health:request-microphone'),
  promptAccessibility: () => ipcRenderer.invoke('health:prompt-accessibility'),
  openPrivacyPane: (target) => ipcRenderer.invoke('system:open-privacy-pane', target),
  writeClipboard: (text) => ipcRenderer.invoke('clipboard:write-text', text),
  updateOverlay: (state) => ipcRenderer.send('overlay:update', state),
  hideOverlay: () => ipcRenderer.send('overlay:hide'),
  cancelFromOverlay: () => ipcRenderer.send('overlay:cancel-recording'),
  setCleanupStyleFromOverlay: (cleanupStyle) =>
    ipcRenderer.send('overlay:set-cleanup-style', cleanupStyle),
  onToggleFromShortcut: (callback) => {
    const listener = (): void => callback();
    ipcRenderer.on('recorder:toggle-from-shortcut', listener);

    return () => {
      ipcRenderer.removeListener('recorder:toggle-from-shortcut', listener);
    };
  },
  onCancelFromOverlay: (callback) => {
    const listener = (): void => callback();
    ipcRenderer.on('recorder:cancel-from-overlay', listener);

    return () => {
      ipcRenderer.removeListener('recorder:cancel-from-overlay', listener);
    };
  },
  onSetCleanupStyleFromOverlay: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, cleanupStyle?: CleanupStyle): void =>
      callback(normalizeCleanupStyle(cleanupStyle));
    ipcRenderer.on('recorder:set-cleanup-style', listener);

    return () => {
      ipcRenderer.removeListener('recorder:set-cleanup-style', listener);
    };
  },
  onOverlayState: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: OverlayState): void => callback(state);
    ipcRenderer.on('overlay:state', listener);

    return () => {
      ipcRenderer.removeListener('overlay:state', listener);
    };
  },
  onDictationPhase: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, phase: ActiveProcessingPhase): void =>
      callback(phase);
    ipcRenderer.on('dictation:phase', listener);

    return () => {
      ipcRenderer.removeListener('dictation:phase', listener);
    };
  },
  onSettingsChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, result: SaveSettingsResult): void => callback(result);
    ipcRenderer.on('settings:changed', listener);

    return () => {
      ipcRenderer.removeListener('settings:changed', listener);
    };
  }
};

contextBridge.exposeInMainWorld('saywright', api);
