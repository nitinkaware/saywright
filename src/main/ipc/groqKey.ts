import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { AppState } from '../appState';
import { runGroqCleanup } from '../groqCleanup';
import { saveGroqApiKey } from '../groqCredentials';

export function registerGroqKeyIpc(state: AppState): void {
  let saving = false;

  function requireMainWindow(event: IpcMainInvokeEvent): void {
    if (event.sender !== state.mainWindow?.webContents) {
      throw new Error('Groq settings are only available in the main window.');
    }
  }

  ipcMain.handle('settings:groq-key-status', (event) => {
    requireMainWindow(event);
    return Boolean(state.groqApiKey);
  });

  ipcMain.handle('settings:save-groq-key', async (event, candidate: unknown) => {
    requireMainWindow(event);
    if (saving) throw new Error('A Groq key change is already in progress.');
    if (candidate !== null && (typeof candidate !== 'string' || !candidate.trim())) {
      throw new Error('Enter a Groq API key.');
    }

    const key = typeof candidate === 'string' ? candidate.trim() : '';
    saving = true;
    try {
      await saveGroqApiKey(key);
      state.groqApiKey = key;
      return Boolean(key);
    } finally {
      saving = false;
    }
  });

  ipcMain.handle('settings:test-groq-key', async (event) => {
    requireMainWindow(event);
    await runGroqCleanup({
      apiKey: state.groqApiKey,
      instructions: 'Add capitalization and punctuation. Return only the corrected text.',
      rawText: 'this is a test'
    });
  });
}
