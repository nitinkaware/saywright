import { ipcMain, type WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import type { AppState } from './appState';
import { LiveTranscription, type LiveTranscript } from './liveTranscription';
import { buildTranscriptionHints } from './transcriptionVocabulary';
import { loadVocabulary } from './vocabularyStore';
import { LIVE_TRANSCRIPTION_MODEL } from '../shared/modelRegistry';

export function registerLiveDictation(
  state: AppState,
  noiseReduction: () => boolean | undefined,
  createSession = (key: string, keywords: string[] | undefined, filter: boolean) =>
    new LiveTranscription(key, keywords, filter)
) {
  let active: {
    id: string;
    sender: WebContents;
    session?: LiveTranscription;
    detach: () => void;
  } | undefined;

  function discard(): void {
    active?.detach();
    active?.session?.discard();
    active = undefined;
  }

  ipcMain.handle('dictation:live-begin', async ({ sender }) => {
    const filter = noiseReduction();
    const apiKey = state.settings.apiKey || process.env.OPENAI_API_KEY;
    if (filter === undefined || !apiKey || sender !== state.mainWindow?.webContents) return null;

    discard();
    const id = randomUUID();
    const abandon = () => { if (active?.id === id) discard(); };
    const detach = () => {
      sender.removeListener('did-start-loading', abandon);
      sender.removeListener('render-process-gone', abandon);
      sender.removeListener('destroyed', abandon);
    };
    active = { id, sender, detach };
    sender.once('did-start-loading', abandon);
    sender.once('render-process-gone', abandon);
    sender.once('destroyed', abandon);
    try {
      const { keywords } = buildTranscriptionHints(LIVE_TRANSCRIPTION_MODEL, await loadVocabulary());
      if (active?.id !== id || sender.isDestroyed()) return null;
      active.session = createSession(apiKey, keywords, filter);
      return id;
    } catch (error) {
      abandon();
      throw error;
    }
  });

  ipcMain.on('dictation:live-audio', ({ sender }, id: unknown, audio: unknown) => {
    if (active?.id === id && active?.sender === sender && audio instanceof ArrayBuffer) {
      active.session?.append(audio);
    }
  });

  ipcMain.on('dictation:live-discard', ({ sender }, id: unknown) => {
    if (active?.id === id && active?.sender === sender) discard();
  });

  return {
    finish(sender: WebContents, id: string | undefined): Promise<LiveTranscript> | undefined {
      if (!id || active?.sender !== sender || active.id !== id) return;
      const { session, detach } = active;
      active = undefined;
      detach();
      return session?.finish();
    },
    discard
  };
}
