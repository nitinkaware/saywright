import { BrowserWindow, Menu, Tray, app, clipboard, globalShortcut, ipcMain, nativeImage, screen, shell } from 'electron';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { runDictationPipeline, type DictationPipelineInput } from './openaiPipeline';
import { loadSettings, normalizeSettings, saveSettings } from './settingsStore';
import { DEFAULT_SETTINGS, type AppSettings, type DeliveryResult, type ReturnBehavior, type SaveSettingsResult } from '../shared/settings';
import type { OverlayState } from '../shared/overlay';

const execFileAsync = promisify(execFile);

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

function createTrayIcon(): Electron.NativeImage {
  const size = 18;
  const radius = 7;
  const center = (size - 1) / 2;
  const bitmap = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 4;
      const distance = Math.hypot(x - center, y - center);

      if (distance <= radius) {
        bitmap[offset] = 0;
        bitmap[offset + 1] = 0;
        bitmap[offset + 2] = 0;
        bitmap[offset + 3] = 255;
      }
    }
  }

  const icon = nativeImage.createFromBitmap(bitmap, { width: size, height: size, scaleFactor: 1 });
  icon.setTemplateImage(true);

  return icon;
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
  globalShortcut.unregisterAll();
});

ipcMain.handle('dictation:process', async (_event, input: DictationPipelineInput) => {
  return runDictationPipeline(input);
});

ipcMain.handle('clipboard:write-text', (_event, text: string) => {
  clipboard.writeText(text);
  return true;
});

ipcMain.handle('text:deliver', async (_event, text: string, behavior: ReturnBehavior): Promise<DeliveryResult> => {
  clipboard.writeText(text);

  if (behavior !== 'autoPaste') {
    return {
      behavior: 'copy',
      pasted: false,
      message: 'Cleaned text copied to clipboard.'
    };
  }

  if (process.platform !== 'darwin') {
    return {
      behavior,
      pasted: false,
      message: 'Auto-paste is currently macOS-only in this prototype. Text copied instead.'
    };
  }

  try {
    await sleep(80);
    await execFileAsync('osascript', [
      '-e',
      'tell application "System Events" to keystroke "v" using command down'
    ]);

    return {
      behavior,
      pasted: true,
      message: 'Cleaned text pasted into active app.'
    };
  } catch (error) {
    console.warn('Auto-paste failed.', error);
    return {
      behavior,
      pasted: false,
      message: 'Paste failed. Text copied to clipboard.'
    };
  }
});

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
  updateTrayMenu();

  return {
    settings: currentSettings,
    shortcutRegistered
  };
});

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
