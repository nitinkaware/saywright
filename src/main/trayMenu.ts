import { Menu, Tray, app } from 'electron';
import type { AppState } from './appState';
import { saveSettings } from './settingsStore';
import { createTrayIcon } from './trayIcon';
import { hideOverlay } from './windows/overlayWindow';
import { sendRecorderCommand, showMainWindow } from './windows/mainWindow';
import type { ReturnBehavior } from '../shared/settings';
import { canAutoPasteOnPlatform } from '../shared/platform';

export function createTray(state: AppState): void {
  state.tray = new Tray(createTrayIcon());
  state.tray.setToolTip('Saywright');

  // On Windows, left-click does not open the context menu automatically.
  if (process.platform === 'win32') {
    state.tray.on('click', () => {
      state.tray?.popUpContextMenu();
    });
  }

  updateTrayMenu(state);
}

export function updateTrayMenu(state: AppState): void {
  if (!state.tray) {
    return;
  }

  const recorderState = state.recorderState;
  const isRecording = recorderState === 'recording';
  const isProcessing = recorderState === 'processing';
  const isAutoPaste = state.settings.returnBehavior === 'autoPaste';
  const canAutoPaste = canAutoPasteOnPlatform(process.platform);

  const menu = Menu.buildFromTemplate([
    {
      label: 'Show Saywright',
      click: () => showMainWindow(state)
    },
    {
      label: recorderState === 'starting' ? 'Cancel Recording' : isRecording ? 'Stop Recording' : 'Start Recording',
      enabled: !isProcessing,
      click: () => sendRecorderCommand(state, 'recorder:toggle-from-shortcut')
    },
    {
      label: 'Hide Overlay',
      click: () => hideOverlay(state)
    },
    {
      label: `Return: ${isAutoPaste && canAutoPaste ? 'Auto-paste' : 'Copy only'}`,
      enabled: canAutoPaste,
      click: () => {
        void toggleReturnBehavior(state);
      }
    },
    { type: 'separator' },
    {
      label: 'Quit Saywright',
      click: () => {
        state.isQuitting = true;
        app.quit();
      }
    }
  ]);

  state.tray.setContextMenu(menu);
}

async function toggleReturnBehavior(state: AppState): Promise<void> {
  if (!canAutoPasteOnPlatform(process.platform)) {
    return;
  }

  const returnBehavior: ReturnBehavior =
    state.settings.returnBehavior === 'autoPaste' ? 'copy' : 'autoPaste';
  state.settings = await saveSettings({
    ...state.settings,
    returnBehavior
  });
  updateTrayMenu(state);
  state.mainWindow?.webContents.send('settings:changed', {
    settings: state.settings,
    dictationShortcutRegistered: state.dictationShortcutRegistered
  });
}
