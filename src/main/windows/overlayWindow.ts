import { BrowserWindow, screen } from 'electron';
import { join } from 'node:path';
import type { AppState } from '../appState';
import type { OverlayState } from '../../shared/overlay';
import { getMacPasteTarget } from '../delivery';
import { updateTrayMenu } from '../trayMenu';
import { overlayFrame } from './overlayFrame';

export function createOverlayWindow(state: AppState): void {
  const frame = overlayFrame(screen.getPrimaryDisplay().workArea);
  const window = new BrowserWindow({
    ...frame,
    frame: false,
    transparent: true,
    hasShadow: false,
    ...(process.platform === 'darwin' && { type: 'panel' }),
    focusable: false,
    acceptFirstMouse: true,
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
      autoplayPolicy: 'no-user-gesture-required',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  state.overlayWindow = window;
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  window.setAlwaysOnTop(true, 'floating');

  function reposition(): void {
    if (state.overlayDisplayId !== null) positionOverlay(state);
  }
  screen.on('display-removed', reposition);
  screen.on('display-metrics-changed', reposition);
  window.webContents.on('did-finish-load', () => {
    if (state.latestOverlayState) window.webContents.send('overlay:state', state.latestOverlayState);
  });
  window.on('closed', () => {
    screen.removeListener('display-removed', reposition);
    screen.removeListener('display-metrics-changed', reposition);
    state.overlayWindow = null;
    state.overlayDisplayId = null;
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(`${process.env.ELECTRON_RENDERER_URL}/overlay.html`);
  } else {
    void window.loadFile(join(__dirname, '../renderer/overlay.html'));
  }
}

function positionOverlay(state: AppState): void {
  const display = screen.getAllDisplays().find((candidate) => candidate.id === state.overlayDisplayId)
    ?? screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  state.overlayDisplayId = display.id;
  const window = state.overlayWindow;
  if (!window) return;

  const frame = overlayFrame(display.workArea);
  const { x, y, width, height } = window.getBounds();
  if (x !== frame.x || y !== frame.y || width !== frame.width || height !== frame.height) window.setBounds(frame);
}

export function updateOverlay(state: AppState, overlayState: OverlayState): void {
  const previousState = state.recorderState;
  state.latestOverlayState = overlayState;
  state.recorderState = overlayState.state;
  state.overlayWindow?.webContents.send('overlay:state', overlayState);

  if (overlayState.state !== 'recording' && overlayState.state !== 'processing') {
    state.overlayPasteTarget = null;
  }
  if (overlayState.state === 'idle' || overlayState.state === 'done') {
    state.overlayDisplayId = null;
    hideOverlay(state);
    if (previousState !== state.recorderState) updateTrayMenu(state);
    return;
  }

  if (overlayState.state === 'recording' && previousState !== 'recording') {
    if (process.platform === 'darwin' && state.settings.returnBehavior === 'autoPaste') {
      state.overlayPasteTarget = { pid: getMacPasteTarget(), stoppedFromOverlay: false };
    }
  }
  if (state.overlayDisplayId === null) positionOverlay(state);
  const window = state.overlayWindow;
  if (window && (window.getOpacity() === 0 || !window.isVisible())) {
    window.setOpacity(1);
    window.setIgnoreMouseEvents(false);
    window.showInactive();
  }
  if (previousState !== state.recorderState) updateTrayMenu(state);

  clearTimeout(state.overlayHideTimer);
  if (overlayState.state === 'error') {
    state.overlayHideTimer = setTimeout(() => hideOverlay(state), 5000);
  }
}

export function hideOverlay(state: AppState): void {
  clearTimeout(state.overlayHideTimer);
  const window = state.overlayWindow;
  if (window) {
    window.setIgnoreMouseEvents(true);
    window.setOpacity(0);
    window.hide();
  }
}
