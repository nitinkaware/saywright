import { app, globalShortcut } from 'electron';
import { createAppState } from './appState';
import { bootstrapApp, registerIpcHandlers, teardownApp } from './ipc/handlers';
import { registerDictationShortcut } from './shortcuts';
import { createTray } from './trayMenu';
import { createOverlayWindow } from './windows/overlayWindow';
import { createMainWindow, showMainWindow } from './windows/mainWindow';
import { registerDictationIpc } from './ipc/dictation';

const state = createAppState();
registerIpcHandlers(state);
const closeLiveDictation = registerDictationIpc(state);

app.whenReady().then(async () => {
  await bootstrapApp(state);
  createMainWindow(state);
  createOverlayWindow(state);
  createTray(state);
  registerDictationShortcut(state);

  app.on('activate', () => {
    showMainWindow(state);
  });
});

app.on('before-quit', () => {
  state.isQuitting = true;
});

app.on('will-quit', () => {
  closeLiveDictation();
  teardownApp(state);
  globalShortcut.unregisterAll();
});
