import { app, BrowserWindow, nativeTheme, shell, type BrowserWindowConstructorOptions } from 'electron';
import { release } from 'node:os';
import { join } from 'node:path';
import type { AppState } from '../appState';
type RecorderCommand = 'recorder:toggle-from-shortcut' | 'recorder:cancel-from-overlay' | 'recorder:stop-from-overlay';

const supportsMica = process.platform === 'win32' && Number(release().split('.')[2]) >= 22621;

function windowsChrome() {
  const dark = nativeTheme.shouldUseDarkColors;
  const mica = supportsMica && !nativeTheme.shouldUseHighContrastColors;

  return {
    material: mica ? 'mica' as const : 'none' as const,
    backgroundColor: mica ? '#00000000' : dark ? '#1e1e20' : '#f5f5f7',
    overlay: { color: '#00000000', symbolColor: dark ? '#f5f5f7' : '#202124', height: 40 }
  };
}

function mainWindowChrome(): BrowserWindowConstructorOptions {
  if (process.platform === 'darwin') {
    return {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 16, y: 18 },
      vibrancy: 'sidebar',
      visualEffectState: 'followWindow',
      backgroundColor: '#00000000'
    };
  }

  if (process.platform === 'win32') {
    const { material, backgroundColor, overlay } = windowsChrome();
    return { titleBarStyle: 'hidden', titleBarOverlay: overlay, backgroundMaterial: material, backgroundColor };
  }

  return {};
}

export function createMainWindow(state: AppState): BrowserWindow {
  const window = new BrowserWindow({
    ...mainWindowChrome(),
    width: 1040,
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

  if (process.platform === 'win32') {
    const updateChrome = (): void => {
      const { material, backgroundColor, overlay } = windowsChrome();
      window.setTitleBarOverlay(overlay);
      window.setBackgroundColor(backgroundColor);
      if (supportsMica) window.setBackgroundMaterial(material);
    };
    nativeTheme.on('updated', updateChrome);
    window.once('closed', () => nativeTheme.off('updated', updateChrome));
  }

  window.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  window.on('close', (event) => {
    if (!state.isQuitting) {
      event.preventDefault();
      window.hide();
      if (process.platform === 'darwin') app.setActivationPolicy('accessory');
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
  if (process.platform === 'darwin') app.setActivationPolicy('regular');

  if (!state.mainWindow) {
    createMainWindow(state);
  }

  state.mainWindow?.show();
  state.mainWindow?.focus();
}

export function sendRecorderCommand(state: AppState, channel: RecorderCommand): void {
  if (!state.mainWindow) {
    const createdWindow = createMainWindow(state);

    createdWindow.webContents.once('did-finish-load', () => {
      createdWindow.webContents.send(channel);
    });
    return;
  }

  state.mainWindow.webContents.send(channel);
}
