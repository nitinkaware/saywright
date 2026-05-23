import { BrowserWindow, app, clipboard, globalShortcut, ipcMain, screen, shell } from 'electron';
import { join } from 'node:path';
import { runDictationPipeline, type DictationPipelineInput } from './openaiPipeline';
import { loadSettings, normalizeSettings, saveSettings } from './settingsStore';
import { DEFAULT_SETTINGS, type AppSettings, type SaveSettingsResult } from '../shared/settings';
import type { OverlayState } from '../shared/overlay';

let mainWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let currentSettings: AppSettings = { ...DEFAULT_SETTINGS };
let shortcutRegistered = false;
let latestOverlayState: OverlayState | null = null;
let overlayHideTimer: NodeJS.Timeout | undefined;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 760,
    minHeight: 560,
    title: 'Wisper',
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

function createOverlayWindow(): void {
  const width = 360;
  const height = 124;
  const workArea = screen.getPrimaryDisplay().workArea;

  overlayWindow = new BrowserWindow({
    width,
    height,
    x: workArea.x + workArea.width - width - 24,
    y: workArea.y + 24,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    title: 'Wisper Overlay',
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWindow.setAlwaysOnTop(true, 'floating');

  overlayWindow.webContents.on('did-finish-load', () => {
    if (latestOverlayState) {
      sendOverlayState(latestOverlayState);
    }
  });

  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    overlayWindow.loadURL(`${process.env.ELECTRON_RENDERER_URL}/overlay.html`);
  } else {
    overlayWindow.loadFile(join(__dirname, '../renderer/overlay.html'));
  }
}

function sendOverlayState(state: OverlayState): void {
  latestOverlayState = state;
  overlayWindow?.webContents.send('overlay:state', state);
}

function showOverlay(state: OverlayState): void {
  window.clearTimeout(overlayHideTimer);
  sendOverlayState(state);

  if (!overlayWindow?.isVisible()) {
    overlayWindow?.showInactive();
  }

  if (state.state === 'done') {
    overlayHideTimer = setTimeout(() => {
      overlayWindow?.hide();
    }, 1400);
  }
}

function registerShortcut(shortcut: string): boolean {
  try {
    shortcutRegistered = globalShortcut.register(shortcut, () => {
      mainWindow?.webContents.send('recorder:toggle-from-shortcut');
    });
  } catch (error) {
    console.warn(`Unable to register global shortcut: ${shortcut}`, error);
    shortcutRegistered = false;
  }

  if (!shortcutRegistered) {
    console.warn(`Unable to register global shortcut: ${shortcut}`);
  }

  return shortcutRegistered;
}

app.whenReady().then(async () => {
  currentSettings = await loadSettings();

  createWindow();
  createOverlayWindow();
  registerShortcut(currentSettings.shortcut);

  app.on('activate', () => {
    if (!mainWindow) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

ipcMain.handle('dictation:process', async (_event, input: DictationPipelineInput) => {
  return runDictationPipeline(input);
});

ipcMain.handle('clipboard:write-text', (_event, text: string) => {
  clipboard.writeText(text);
  return true;
});

ipcMain.on('overlay:update', (_event, state: OverlayState) => {
  if (state.state === 'idle') {
    sendOverlayState(state);
    overlayWindow?.hide();
    return;
  }

  showOverlay(state);
});

ipcMain.on('overlay:cancel-recording', () => {
  mainWindow?.webContents.send('recorder:cancel-from-overlay');
});

ipcMain.handle('settings:get', (): SaveSettingsResult => {
  return {
    settings: currentSettings,
    shortcutRegistered
  };
});

ipcMain.handle('settings:save', async (_event, candidate: unknown): Promise<SaveSettingsResult> => {
  const nextSettings = normalizeSettings(candidate);
  const previousSettings = currentSettings;

  if (nextSettings.shortcut !== previousSettings.shortcut || !shortcutRegistered) {
    globalShortcut.unregister(previousSettings.shortcut);

    if (!registerShortcut(nextSettings.shortcut)) {
      registerShortcut(previousSettings.shortcut);
      throw new Error(`Shortcut "${nextSettings.shortcut}" could not be registered. It may be invalid or already used by another app.`);
    }
  }

  currentSettings = await saveSettings(nextSettings);

  return {
    settings: currentSettings,
    shortcutRegistered
  };
});
