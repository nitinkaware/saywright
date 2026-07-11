import { BrowserWindow, screen } from 'electron';
import { join } from 'node:path';
import type { AppState } from '../appState';
import type { OverlayState } from '../../shared/overlay';
import { updateTrayMenu } from '../trayMenu';

const OVERLAY_WIDTH = 400;
const OVERLAY_MARGIN = 24;

function overlayHeight(state: OverlayState): number {
  switch (state.state) {
    case 'processing':
      return 140;
    case 'recording':
      return 150;
    case 'done':
    case 'error':
      return 92;
    case 'idle':
      return 80;
    default: {
      const exhaustive: never = state.state;
      return exhaustive;
    }
  }
}

export function overlayFrame(state: OverlayState): { width: number; height: number; x: number; y: number } {
  const height = overlayHeight(state);
  const workArea = screen.getPrimaryDisplay().workArea;

  return {
    width: OVERLAY_WIDTH,
    height,
    x: workArea.x + workArea.width - OVERLAY_WIDTH - OVERLAY_MARGIN,
    y: workArea.y + OVERLAY_MARGIN
  };
}

export function createOverlayWindow(state: AppState): void {
  const initial: OverlayState = {
    state: 'idle',
    processingPhase: 'idle',
    timer: '00:00',
    statusMessage: '',
    cleanupStyle: null
  };
  const frame = overlayFrame(initial);

  state.overlayWindow = new BrowserWindow({
    width: frame.width,
    height: frame.height,
    x: frame.x,
    y: frame.y,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    title: 'Saywright Overlay',
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  state.overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  state.overlayWindow.setAlwaysOnTop(true, 'floating');

  state.overlayWindow.webContents.on('did-finish-load', () => {
    if (state.latestOverlayState) {
      sendOverlayState(state, state.latestOverlayState);
    }
  });

  state.overlayWindow.on('closed', () => {
    state.overlayWindow = null;
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void state.overlayWindow.loadURL(`${process.env.ELECTRON_RENDERER_URL}/overlay.html`);
  } else {
    void state.overlayWindow.loadFile(join(__dirname, '../renderer/overlay.html'));
  }
}

export function sendOverlayState(state: AppState, overlayState: OverlayState): void {
  state.latestOverlayState = overlayState;
  state.recorderState = overlayState.state;
  state.overlayWindow?.setBounds(overlayFrame(overlayState));
  state.overlayWindow?.webContents.send('overlay:state', overlayState);
  updateTrayMenu(state);
}

export function showOverlay(state: AppState, overlayState: OverlayState): void {
  clearTimeout(state.overlayHideTimer);
  sendOverlayState(state, overlayState);

  if (!state.overlayWindow?.isVisible()) {
    state.overlayWindow?.showInactive();
  }

  if (overlayState.state === 'done') {
    state.overlayHideTimer = setTimeout(() => {
      hideOverlay(state);
    }, 1400);
  }

  if (overlayState.state === 'error') {
    state.overlayHideTimer = setTimeout(() => {
      hideOverlay(state);
    }, 5000);
  }
}

export function hideOverlay(state: AppState): void {
  clearTimeout(state.overlayHideTimer);
  state.overlayWindow?.hide();
}
