import { contextBridge, ipcRenderer } from 'electron';
import type { DictationPipelineInput, DictationPipelineResult } from '../main/openaiPipeline';
import type { AppSettings, SaveSettingsResult } from '../shared/settings';
import type { OverlayState } from '../shared/overlay';

export interface WisperApi {
  getSettings: () => Promise<SaveSettingsResult>;
  saveSettings: (settings: AppSettings) => Promise<SaveSettingsResult>;
  processDictation: (input: DictationPipelineInput) => Promise<DictationPipelineResult>;
  writeClipboard: (text: string) => Promise<boolean>;
  updateOverlay: (state: OverlayState) => void;
  hideOverlay: () => void;
  cancelFromOverlay: () => void;
  onToggleFromShortcut: (callback: () => void) => () => void;
  onCancelFromOverlay: (callback: () => void) => () => void;
  onOverlayState: (callback: (state: OverlayState) => void) => () => void;
}

const api: WisperApi = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  processDictation: (input) => ipcRenderer.invoke('dictation:process', input),
  writeClipboard: (text) => ipcRenderer.invoke('clipboard:write-text', text),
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
  }
};

contextBridge.exposeInMainWorld('wisper', api);
