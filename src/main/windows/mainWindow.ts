import { BrowserWindow, shell } from 'electron';
import { join } from 'node:path';
import type { AppState } from '../appState';
import type { CleanupStyle } from '../../shared/dictation';

type RecorderCommand =
  | ['recorder:toggle-from-shortcut']
  | ['recorder:cancel-from-overlay']
  | ['recorder:set-cleanup-style', CleanupStyle];

export function createMainWindow(state: AppState): BrowserWindow {
  const window = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 760,
    minHeight: 560,
    title: 'Saywright',
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  state.mainWindow = window;

  window.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  window.on('close', (event) => {
    if (!state.isQuitting) {
      event.preventDefault();
      window.hide();
    }
  });

  window.on('closed', () => {
    state.mainWindow = null;
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'));
  }

  return window;
}

export function showMainWindow(state: AppState): void {
  if (!state.mainWindow) {
    createMainWindow(state);
  }

  state.mainWindow?.show();
  state.mainWindow?.focus();
}

export function sendRecorderCommand(state: AppState, ...command: RecorderCommand): void {
  const [channel, payload] = command;

  if (!state.mainWindow) {
    const createdWindow = createMainWindow(state);

    createdWindow.webContents.once('did-finish-load', () => {
      if (channel === 'recorder:set-cleanup-style') {
        createdWindow.webContents.send(channel, payload);
        return;
      }

      createdWindow.webContents.send(channel);
    });
    return;
  }

  if (channel === 'recorder:set-cleanup-style') {
    state.mainWindow.webContents.send(channel, payload);
    return;
  }

  state.mainWindow.webContents.send(channel);
}
