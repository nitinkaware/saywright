import { app, globalShortcut } from 'electron';
import { createAppState } from './appState';
import { bootstrapApp, registerIpcHandlers, teardownApp } from './ipc/handlers';
import { registerShortcut } from './shortcuts';
import { createTray } from './trayMenu';
import { createOverlayWindow } from './windows/overlayWindow';
import { createMainWindow, showMainWindow } from './windows/mainWindow';

const state = createAppState();

registerIpcHandlers(state);

app.whenReady().then(async () => {
  await bootstrapApp(state);
  createMainWindow(state);
  createOverlayWindow(state);
  createTray(state);
  registerShortcut(state, state.settings.shortcut);

  app.on('activate', () => {
    showMainWindow(state);
  });
});

app.on('before-quit', () => {
  state.isQuitting = true;
});

app.on('will-quit', () => {
  teardownApp(state);
  globalShortcut.unregisterAll();
});
