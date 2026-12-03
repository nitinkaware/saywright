import { ipcMain } from 'electron';
import type { DictationRunInput, DictationRunResult } from '../../shared/dictation';
import type { ActiveProcessingPhase } from '../../shared/overlay';
import type { AppState } from '../appState';
import { runDictation } from '../dictationRun';
import { pasteIntoActiveApp } from '../delivery';
import { registerLiveDictation } from '../liveDictationIpc';
import type { CleanupUsage, DictationPipelineOptions, TranscriptionSource } from '../openaiPipeline';

export type DictationProfile = (
  | { mode: 'file' }
  | { mode: 'live'; noiseReduction: boolean }
) & { cleanupTier?: DictationPipelineOptions['cleanupTier'] };

export type DictationEvent =
  | { kind: 'phase'; phase: ActiveProcessingPhase }
  | { kind: 'transcribed'; rawText: string; source: TranscriptionSource }
  | { kind: 'completed'; result: DictationRunResult; cleanupUsage: CleanupUsage };

interface DictationIpcOptions {
  profile?: () => DictationProfile;
  observe?: (event: DictationEvent) => void;
  paste?: () => Promise<void>;
}

export function registerDictationIpc(state: AppState, options: DictationIpcOptions = {}): () => void {
  const profile = options.profile ?? ((): DictationProfile => state.settings.transcriptionMode === 'live'
    ? { mode: 'live', noiseReduction: false }
    : { mode: 'file' });
  const live = registerLiveDictation(state, () => {
    const selected = profile();
    return selected.mode === 'live' ? selected.noiseReduction : undefined;
  });

  ipcMain.handle('dictation:run', async ({ sender }, input: DictationRunInput) => {
    if (sender !== state.mainWindow?.webContents) {
      throw new Error('Dictation can only run from the recorder window.');
    }
    const selected = profile();
    const transcript = live.finish(sender, input.liveSessionId);
    const liveRequested = transcript !== undefined || selected.mode === 'live';
    const cleanupTier = selected.cleanupTier ??
      (liveRequested && input.cleanupModel === 'gpt-6-luna' ? 'priority' : undefined);
    const pasteTarget = state.overlayPasteTarget;
    const { result, cleanupUsage } = await runDictation(input, {
      returnBehavior: state.settings.returnBehavior,
      historyLimit: state.settings.historyLimit,
      budget: {
        monthlyBudgetEnabled: state.settings.monthlyBudgetEnabled,
        monthlyBudgetUsd: state.settings.monthlyBudgetUsd,
        budgetWarningThresholdPercent: state.settings.budgetWarningThresholdPercent
      },
      onPhase: (phase) => {
        if (!sender.isDestroyed()) sender.send('dictation:phase', phase);
        options.observe?.({ kind: 'phase', phase });
      },
      pipeline: {
        cleanupTier,
        groqApiKey: state.groqApiKey,
        liveTranscript: liveRequested
          ? transcript ?? Promise.resolve({ reason: 'capture-unavailable', audioMs: 0 })
          : undefined,
        afterTranscribe: options.observe &&
          ((rawText, source) => options.observe?.({ kind: 'transcribed', rawText, source }))
      },
      paste: options.paste ?? (pasteTarget?.stoppedFromOverlay
        ? async () => pasteIntoActiveApp(await pasteTarget.pid)
        : undefined)
    });
    options.observe?.({ kind: 'completed', result, cleanupUsage });
    return result;
  });
  return live.discard;
}
