import { BrowserWindow, Menu, Tray, app, clipboard, globalShortcut, ipcMain, nativeImage, screen, shell } from 'electron';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { addHistoryEntry, closeHistoryStore, initializeHistoryStore, listHistory, pruneHistory } from './historyStore';
import { runDictationPipeline, type DictationPipelineInput } from './openaiPipeline';
import { loadSettings, normalizeSettings, saveSettings } from './settingsStore';
import type { DictationHistoryEntry } from '../shared/history';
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
  const scaleFactor = 2;
  const logicalSize = 18;
  const pixelSize = logicalSize * scaleFactor;
  const bitmap = Buffer.alloc(pixelSize * pixelSize * 4);

  drawSoftLine(bitmap, pixelSize, scaleFactor, 3.1, 4.6, 5.9, 13.7, 1.25, 235);
  drawSoftLine(bitmap, pixelSize, scaleFactor, 5.9, 13.7, 9, 7.3, 1.25, 235);
  drawSoftLine(bitmap, pixelSize, scaleFactor, 9, 7.3, 12.1, 13.7, 1.25, 235);
  drawSoftLine(bitmap, pixelSize, scaleFactor, 12.1, 13.7, 14.9, 4.6, 1.25, 235);
  drawRoundedBar(bitmap, pixelSize, scaleFactor, 4.6, 7.8, 1.5, 4.6, 0.75, 185);
  drawRoundedBar(bitmap, pixelSize, scaleFactor, 8.25, 5.2, 1.5, 7.2, 0.75, 185);
  drawRoundedBar(bitmap, pixelSize, scaleFactor, 11.9, 7.8, 1.5, 4.6, 0.75, 185);

  const icon = nativeImage.createFromBitmap(bitmap, { width: pixelSize, height: pixelSize, scaleFactor });
  icon.setTemplateImage(true);

  return icon;
}

function drawRoundedBar(
  bitmap: Buffer,
  size: number,
  scaleFactor: number,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  alpha: number
): void {
  const left = Math.floor((x - radius) * scaleFactor);
  const top = Math.floor((y - radius) * scaleFactor);
  const right = Math.ceil((x + width + radius) * scaleFactor);
  const bottom = Math.ceil((y + height + radius) * scaleFactor);

  for (let pixelY = top; pixelY <= bottom; pixelY += 1) {
    for (let pixelX = left; pixelX <= right; pixelX += 1) {
      const logicalX = (pixelX + 0.5) / scaleFactor;
      const logicalY = (pixelY + 0.5) / scaleFactor;
      const closestX = clamp(logicalX, x + radius, x + width - radius);
      const closestY = clamp(logicalY, y + radius, y + height - radius);
      const distance = Math.hypot(logicalX - closestX, logicalY - closestY);
      const coverage = clamp(radius + 0.5 - distance, 0, 1);

      if (coverage > 0) {
        blendTemplatePixel(bitmap, size, pixelX, pixelY, Math.round(alpha * coverage));
      }
    }
  }
}

function drawSoftLine(
  bitmap: Buffer,
  size: number,
  scaleFactor: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  radius: number,
  alpha: number
): void {
  const left = Math.floor((Math.min(x1, x2) - radius - 1) * scaleFactor);
  const top = Math.floor((Math.min(y1, y2) - radius - 1) * scaleFactor);
  const right = Math.ceil((Math.max(x1, x2) + radius + 1) * scaleFactor);
  const bottom = Math.ceil((Math.max(y1, y2) + radius + 1) * scaleFactor);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;

  for (let pixelY = top; pixelY <= bottom; pixelY += 1) {
    for (let pixelX = left; pixelX <= right; pixelX += 1) {
      const logicalX = (pixelX + 0.5) / scaleFactor;
      const logicalY = (pixelY + 0.5) / scaleFactor;
      const segmentPosition = lengthSquared === 0 ? 0 : clamp(((logicalX - x1) * dx + (logicalY - y1) * dy) / lengthSquared, 0, 1);
      const closestX = x1 + segmentPosition * dx;
      const closestY = y1 + segmentPosition * dy;
      const distance = Math.hypot(logicalX - closestX, logicalY - closestY);
      const coverage = clamp(radius + 0.5 - distance, 0, 1);

      if (coverage > 0) {
        blendTemplatePixel(bitmap, size, pixelX, pixelY, Math.round(alpha * coverage));
      }
    }
  }
}

function blendTemplatePixel(bitmap: Buffer, size: number, x: number, y: number, alpha: number): void {
  if (x < 0 || y < 0 || x >= size || y >= size) {
    return;
  }

  const offset = (y * size + x) * 4;
  bitmap[offset] = 0;
  bitmap[offset + 1] = 0;
  bitmap[offset + 2] = 0;
  bitmap[offset + 3] = Math.max(bitmap[offset + 3], alpha);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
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

ipcMain.handle('dictation:process', async (_event, input: DictationPipelineInput) => {
  return runDictationPipeline(input);
});

ipcMain.handle('clipboard:write-text', (_event, text: string) => {
  clipboard.writeText(text);
  return true;
});

ipcMain.handle('text:deliver', async (_event, text: string, behavior: ReturnBehavior): Promise<DeliveryResult> => {
  clipboard.writeText(text);

  let delivery: DeliveryResult;

  if (behavior !== 'autoPaste') {
    delivery = {
      behavior: 'copy',
      pasted: false,
      message: 'Cleaned text copied to clipboard.'
    };
  } else if (process.platform !== 'darwin') {
    delivery = {
      behavior,
      pasted: false,
      message: 'Auto-paste is currently macOS-only in this prototype. Text copied instead.'
    };
  } else {
    try {
      await sleep(80);
      await execFileAsync('osascript', [
        '-e',
        'tell application "System Events" to keystroke "v" using command down'
      ]);

      delivery = {
        behavior,
        pasted: true,
        message: 'Cleaned text pasted into active app.'
      };
    } catch (error) {
      console.warn('Auto-paste failed.', error);
      delivery = {
        behavior,
        pasted: false,
        message: 'Paste failed. Text copied to clipboard.'
      };
    }
  }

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

  return delivery;
});

ipcMain.handle('history:list', (): DictationHistoryEntry[] => {
  try {
    return listHistory(currentSettings.historyLimit);
  } catch (error) {
    console.warn('Unable to load dictation history.', error);
    return [];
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

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
