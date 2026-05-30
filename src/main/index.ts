import { BrowserWindow, Menu, Tray, app, clipboard, globalShortcut, ipcMain, screen, shell } from 'electron';
import { join } from 'node:path';
import { deliverCleanedText } from './delivery';
import {
  addHistoryEntry,
  closeHistoryStore,
  deleteHistoryEntry,
  initializeHistoryStore,
  listHistory,
  pruneHistory
} from './historyStore';
import { runCleanup, runTranscription, type CleanupInput, type TranscriptionInput } from './openaiPipeline';
import { loadSettings, normalizeSettings, saveSettings } from './settingsStore';
import { createTrayIcon } from './trayIcon';
import type { DictationCompletionResult, DictationHistoryEntry } from '../shared/history';
import { DEFAULT_SETTINGS, type AppSettings, type DeliveryResult, type ReturnBehavior, type SaveSettingsResult } from '../shared/settings';
import type { OverlayState } from '../shared/overlay';

let mainWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let currentSettings: AppSettings = { ...DEFAULT_SETTINGS };
let shortcutRegistered = false;
let latestOverlayState: OverlayState | null = null;
let overlayHideTimer: NodeJS.Timeout | undefined;
let isQuitting = false;

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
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

  mainWindow = window;

  window.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  window.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      window.hide();
    }
  });

  window.on('closed', () => {
    mainWindow = null;
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    window.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    window.loadFile(join(__dirname, '../renderer/index.html'));
  }

  return window;
}

function createTray(): void {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('Wisper');
  tray.on('click', showMainWindow);
  updateTrayMenu();
}

function updateTrayMenu(): void {
  if (!tray) {
    return;
  }

  const recorderState = latestOverlayState?.state ?? 'idle';
  const isRecording = recorderState === 'recording';
  const isProcessing = recorderState === 'processing';
  const isAutoPaste = currentSettings.returnBehavior === 'autoPaste';

  const menu = Menu.buildFromTemplate([
    {
      label: 'Show Wisper',
      click: showMainWindow
    },
    {
      label: isRecording ? 'Stop Recording' : 'Start Recording',
      enabled: !isProcessing,
      click: sendToggleRecording
    },
    {
      label: 'Hide Overlay',
      click: hideOverlay
    },
    {
      label: `Return: ${isAutoPaste ? 'Auto-paste' : 'Copy only'}`,
      click: () => {
        void toggleReturnBehavior();
      }
    },
    { type: 'separator' },
    {
      label: 'Quit Wisper',
      click: quitWisper
    }
  ]);

  tray.setContextMenu(menu);
}

async function toggleReturnBehavior(): Promise<void> {
  const returnBehavior: ReturnBehavior = currentSettings.returnBehavior === 'autoPaste' ? 'copy' : 'autoPaste';
  currentSettings = await saveSettings({
    ...currentSettings,
    returnBehavior
  });
  updateTrayMenu();
  mainWindow?.webContents.send('settings:changed', currentSettings);
}

function showMainWindow(): void {
  if (!mainWindow) {
    createWindow();
  }

  mainWindow?.show();
  mainWindow?.focus();
}

function quitWisper(): void {
  isQuitting = true;
  app.quit();
}

function sendToggleRecording(): void {
  sendRecorderCommand('recorder:toggle-from-shortcut');
}

function sendRecorderCommand(channel: string): void {
  if (!mainWindow) {
    const createdWindow = createWindow();

    createdWindow.webContents.once('did-finish-load', () => {
      createdWindow.webContents.send(channel);
    });
    return;
  }

  mainWindow.webContents.send(channel);
}

function createOverlayWindow(): void {
  const width = 380;
  const height = 108;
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

function overlayBoundsForState(state: OverlayState): { width: number; height: number } {
  return {
    width: 380,
    height: state.state === 'processing' ? 120 : 96
  };
}

function applyOverlayBounds(state: OverlayState): void {
  if (!overlayWindow) {
    return;
  }

  const { width, height } = overlayBoundsForState(state);
  const workArea = screen.getPrimaryDisplay().workArea;

  overlayWindow.setBounds({
    x: workArea.x + workArea.width - width - 24,
    y: workArea.y + 24,
    width,
    height
  });
}

function sendOverlayState(state: OverlayState): void {
  latestOverlayState = state;
  applyOverlayBounds(state);
  overlayWindow?.webContents.send('overlay:state', state);
  updateTrayMenu();
}

function showOverlay(state: OverlayState): void {
  clearTimeout(overlayHideTimer);
  sendOverlayState(state);

  if (!overlayWindow?.isVisible()) {
    overlayWindow?.showInactive();
  }

  if (state.state === 'done') {
    overlayHideTimer = setTimeout(() => {
      hideOverlay();
    }, 1400);
  }

  if (state.state === 'error') {
    overlayHideTimer = setTimeout(() => {
      hideOverlay();
    }, 5000);
  }
}

function hideOverlay(): void {
  clearTimeout(overlayHideTimer);
  overlayWindow?.hide();
}

function registerShortcut(shortcut: string): boolean {
  try {
    shortcutRegistered = globalShortcut.register(shortcut, () => {
      sendToggleRecording();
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

  try {
    await initializeHistoryStore();
    pruneHistory(currentSettings.historyLimit);
  } catch (error) {
    console.warn('History database is not available.', error);
  }

  createWindow();
  createOverlayWindow();
  createTray();
  registerShortcut(currentSettings.shortcut);

  app.on('activate', () => {
    showMainWindow();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  clearTimeout(overlayHideTimer);
  closeHistoryStore();
  globalShortcut.unregisterAll();
});

ipcMain.handle('dictation:transcribe', async (_event, input: TranscriptionInput) => {
  return runTranscription(input);
});

ipcMain.handle('dictation:cleanup', async (_event, input: CleanupInput) => {
  return runCleanup(input);
});

ipcMain.handle('clipboard:write-text', (_event, text: string) => {
  clipboard.writeText(text);
  return true;
});

ipcMain.handle('text:deliver', async (_event, text: string, behavior: ReturnBehavior): Promise<DeliveryResult> => {
  return deliverCleanedText(text, behavior);
});

ipcMain.handle('dictation:complete', async (_event, text: string, behavior: ReturnBehavior): Promise<DictationCompletionResult> => {
  const delivery = await deliverCleanedText(text, behavior);

  try {
    addHistoryEntry({
      cleanedText: text,
      returnBehavior: delivery.behavior,
      pasted: delivery.pasted,
      historyLimit: currentSettings.historyLimit
    });
  } catch (error) {
    console.warn('Unable to save dictation history.', error);
  }

  return {
    delivery,
    history: safeListHistory()
  };
});

ipcMain.handle('history:list', (): DictationHistoryEntry[] => {
  return safeListHistory();
});

ipcMain.handle('history:delete', (_event, id: unknown): DictationHistoryEntry[] => {
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid history entry id.');
  }

  deleteHistoryEntry(id);
  return safeListHistory();
});

function safeListHistory(): DictationHistoryEntry[] {
  try {
    return listHistory(currentSettings.historyLimit);
  } catch (error) {
    console.warn('Unable to load dictation history.', error);
    return [];
  }
}

ipcMain.on('overlay:update', (_event, state: OverlayState) => {
  if (state.state === 'idle') {
    sendOverlayState(state);
    hideOverlay();
    return;
  }

  showOverlay(state);
});

ipcMain.on('overlay:hide', () => {
  hideOverlay();
});

ipcMain.on('overlay:cancel-recording', () => {
  sendRecorderCommand('recorder:cancel-from-overlay');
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

  try {
    pruneHistory(currentSettings.historyLimit);
  } catch (error) {
    console.warn('Unable to prune dictation history.', error);
  }

  updateTrayMenu();

  return {
    settings: currentSettings,
    shortcutRegistered
  };
});
