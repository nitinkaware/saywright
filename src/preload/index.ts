import { contextBridge, ipcRenderer } from 'electron';
import type { CleanupInput, TranscriptionInput } from '../main/openaiPipeline';
import type { DictationCompletionResult, DictationHistoryEntry } from '../shared/history';
import type { AppSettings, DeliveryResult, ReturnBehavior, SaveSettingsResult } from '../shared/settings';
import type { OverlayState } from '../shared/overlay';

export interface WisperApi {
  getSettings: () => Promise<SaveSettingsResult>;
  saveSettings: (settings: AppSettings) => Promise<SaveSettingsResult>;
  transcribeDictation: (input: TranscriptionInput) => Promise<{ rawText: string }>;
  cleanupDictation: (input: CleanupInput) => Promise<{ cleanedText: string }>;
  completeDictation: (text: string, behavior: ReturnBehavior) => Promise<DictationCompletionResult>;
  getHistory: () => Promise<DictationHistoryEntry[]>;
  deleteHistoryEntry: (id: number) => Promise<DictationHistoryEntry[]>;
  writeClipboard: (text: string) => Promise<boolean>;
  deliverText: (text: string, behavior: ReturnBehavior) => Promise<DeliveryResult>;
  updateOverlay: (state: OverlayState) => void;
  hideOverlay: () => void;
  cancelFromOverlay: () => void;
  onToggleFromShortcut: (callback: () => void) => () => void;
  onCancelFromOverlay: (callback: () => void) => () => void;
  onOverlayState: (callback: (state: OverlayState) => void) => () => void;
  onSettingsChanged: (callback: (settings: AppSettings) => void) => () => void;
}

const api: WisperApi = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  transcribeDictation: (input) => ipcRenderer.invoke('dictation:transcribe', input),
  cleanupDictation: (input) => ipcRenderer.invoke('dictation:cleanup', input),
  completeDictation: (text, behavior) => ipcRenderer.invoke('dictation:complete', text, behavior),
  getHistory: () => ipcRenderer.invoke('history:list'),
  deleteHistoryEntry: (id) => ipcRenderer.invoke('history:delete', id),
  writeClipboard: (text) => ipcRenderer.invoke('clipboard:write-text', text),
  deliverText: (text, behavior) => ipcRenderer.invoke('text:deliver', text, behavior),
  updateOverlay: (state) => ipcRenderer.send('overlay:update', state),
  hideOverlay: () => ipcRenderer.send('overlay:hide'),
  cancelFromOverlay: () => ipcRenderer.send('overlay:cancel-recording'),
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
  onOverlayState: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: OverlayState): void => callback(state);
    ipcRenderer.on('overlay:state', listener);

    return () => {
      ipcRenderer.removeListener('overlay:state', listener);
    };
  },
  onSettingsChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, settings: AppSettings): void => callback(settings);
    ipcRenderer.on('settings:changed', listener);

    return () => {
      ipcRenderer.removeListener('settings:changed', listener);
    };
  }
};

contextBridge.exposeInMainWorld('wisper', api);
