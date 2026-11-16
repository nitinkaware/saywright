import { readFile, stat } from 'node:fs/promises';
import type { DictationRunInput, DictationRunResult } from '../shared/dictation';
import type { ActiveProcessingPhase } from '../shared/overlay';
import type { ReturnBehavior } from '../shared/settings';
import type { DictationFailureStage } from '../shared/recovery';
import {
  type DictationCompletionContext,
  finalizeDictationSuccess
} from './dictationCompletion';
import { runCleanupOnly, runTranscriptionAndCleanup, type CleanupUsage, type DictationPipelineOptions } from './openaiPipeline';
import {
  deleteRecoveryRun,
  getRecoveryRun,
  markRecoveryFailed,
  markRecoveryRetryStarted,
  startRecoverySession,
  updateRecoveryAudioSize,
  updateRecoveryRawText,
  updateRecoveryStatus,
  type RecoverySession,
  type StoredRecoveryRun
} from './recoveryStore';
import { logTiming } from './timing';

// Recovery retries are intentionally copy-only so a later retry cannot paste into an unexpected app.
const RECOVERY_RETRY_RETURN_BEHAVIOR: ReturnBehavior = 'copy';

export interface ActiveRecovery {
  transcribing: () => void;
  saveRawText: (rawText: string, transcriptionModel: string) => void;
  finishSucceeded: () => void;
  markHistoryFailed: (error: unknown) => void;
  preserveFailed: (stage: DictationFailureStage, error: unknown) => Promise<void>;
}

type SavedRecoverySession = RecoverySession & { savedAudio: Promise<number | null> };

export function createActiveRecovery(
  input: DictationRunInput,
  returnBehavior: ReturnBehavior
): ActiveRecovery {
  const recoveryStartedAt = Date.now();
  const recovery = startRecoverySession(
    {
      audioDurationMs: input.audioDurationMs,
      mimeType: input.mimeType,
      transcriptionModel: input.transcriptionModel,
      cleanupModel: input.cleanupModel,
      cleanupStyle: input.cleanupStyle,
      returnBehavior
    },
    input.audioBuffer
  )
    .then((session): SavedRecoverySession => {
      logTiming('recovery row', recoveryStartedAt);

      return {
        ...session,
        savedAudio: session.audioSave
          .then((size) => {
            logTiming('audio save', recoveryStartedAt);
            return size;
          })
          .catch((error) => {
            console.warn('Unable to save recovery audio.', error);
            return null;
          })
      };
    })
    .catch((error) => {
      console.warn('Unable to create recovery recording.', error);
      return null;
    });

  return createRecoveryTracker(recovery);
}

export async function runRecoverablePipeline(
  input: DictationRunInput,
  recovery: ActiveRecovery,
  onPhase: (phase: ActiveProcessingPhase) => void,
  options?: DictationPipelineOptions
): Promise<{ cleanedText: string; cleanupUsage: CleanupUsage; transcriptionModel: string }> {
  let failureStage: DictationFailureStage = 'transcription';
  const transcriptionStartedAt = Date.now();

  recovery.transcribing();

  try {
    const result = await runTranscriptionAndCleanup(input, {
      ...options,
      afterTranscribe: (rawText, source) => {
        logTiming('transcription', transcriptionStartedAt);
        failureStage = 'cleanup';
        recovery.saveRawText(rawText, source.model);
        options?.afterTranscribe?.(rawText, source);
        onPhase('cleaning');
      }
    });

    return {
      cleanedText: result.cleanedText,
      cleanupUsage: result.cleanupUsage,
      transcriptionModel: result.transcriptionModel
    };
  } catch (error) {
    await recovery.preserveFailed(failureStage, error);
    throw error;
  }
}

export async function retryRecoveryRun(
  id: string,
  context: DictationCompletionContext & { apiKey?: string; groqApiKey?: string }
): Promise<DictationRunResult> {
  const run = getRecoveryRun(id);

  if (!run) {
    throw new Error('Recovery recording was not found.');
  }

  if (!run.rawText && !(await hasRecoveryAudio(run))) {
    safeMarkRecoveryFailed(run.id, 'audioSave', 'Recovery audio is not ready for retry.');
    throw new Error('Recovery audio is not ready for retry.');
  }

  if (run.status !== 'failed') {
    throw new Error('Recovery recording is already being processed.');
  }

  const totalStartedAt = Date.now();
  let failureStage: DictationFailureStage = run.rawText ? 'cleanup' : 'transcription';

  if (!markRecoveryRetryStarted(run.id, run.rawText ? 'cleaning' : 'transcribing')) {
    throw new Error('Recovery recording is already being processed.');
  }

  try {
    const pipelineResult = run.rawText
      ? await runCleanupOnly({
          apiKey: context.apiKey,
          groqApiKey: context.groqApiKey,
          cleanupModel: run.cleanupModel,
          cleanupStyle: run.cleanupStyle,
          rawText: run.rawText
        })
      : await retryFullPipeline(run, context, (rawText) => {
          failureStage = 'cleanup';
          updateRecoveryRawText(run.id, rawText, run.transcriptionModel);
        });

    failureStage = 'delivery';
    const result = await finalizeDictationSuccess({
      cleanedText: pipelineResult.cleanedText,
      cleanupStyle: run.cleanupStyle,
      deliveryBehavior: RECOVERY_RETRY_RETURN_BEHAVIOR,
      audioDurationMs: run.audioDurationMs,
      transcriptionModel: run.transcriptionModel,
      cleanupModel: run.cleanupModel,
      cleanupUsage: pipelineResult.cleanupUsage,
      context,
      onHistorySaved: () => {
        deleteRecoveryRun(run.id);
      },
      onHistoryFailed: (error) =>
        safeMarkRecoveryFailed(run.id, 'history', error)
    });

    logTiming('recovery retry total', totalStartedAt);
    return result;
  } catch (error) {
    safeMarkRecoveryFailed(run.id, failureStage, error);
    throw error;
  }
}

async function retryFullPipeline(
  run: StoredRecoveryRun,
  keys: { apiKey?: string; groqApiKey?: string },
  afterTranscribe: (rawText: string) => void
): Promise<{ cleanedText: string; cleanupUsage: CleanupUsage }> {
  const audio = await readFile(run.audioPath);
  const audioBuffer = audio.buffer.slice(
    audio.byteOffset,
    audio.byteOffset + audio.byteLength
  ) as ArrayBuffer;
  const result = await runTranscriptionAndCleanup(
    {
      apiKey: keys.apiKey,
      audioBuffer,
      audioDurationMs: run.audioDurationMs,
      mimeType: run.mimeType,
      transcriptionModel: run.transcriptionModel,
      cleanupModel: run.cleanupModel,
      cleanupStyle: run.cleanupStyle
    },
    { afterTranscribe, groqApiKey: keys.groqApiKey }
  );

  return {
    cleanedText: result.cleanedText,
    cleanupUsage: result.cleanupUsage
  };
}

function createRecoveryTracker(recoveryPromise: Promise<SavedRecoverySession | null>): ActiveRecovery {
  let resolvedRecovery: SavedRecoverySession | null = null;
  let completed = false;
  const pendingActions: Promise<void>[] = [];

  void recoveryPromise.then((recovery) => {
    resolvedRecovery = recovery;

    if (completed && recovery) {
      deleteRecoveryRun(recovery.run.id);
    }
  });

  const enqueue = (action: (recovery: SavedRecoverySession) => void): void => {
    const pendingAction = recoveryPromise
      .then((recovery) => {
        if (recovery) {
          action(recovery);
        }
      })
      .catch((error) => {
        console.warn('Unable to update recovery recording.', error);
      });
    pendingActions.push(pendingAction);
  };

  return {
    transcribing: () => {
      enqueue((recovery) => updateRecoveryStatus(recovery.run.id, 'transcribing'));
    },
    saveRawText: (rawText, transcriptionModel) => {
      enqueue((recovery) => updateRecoveryRawText(recovery.run.id, rawText, transcriptionModel));
    },
    finishSucceeded: () => {
      completed = true;

      if (resolvedRecovery) {
        deleteRecoveryRun(resolvedRecovery.run.id);
      }
    },
    markHistoryFailed: (error) => {
      enqueue((recovery) => markRecoveryFailed({
        id: recovery.run.id,
        stage: 'history',
        message: errorMessage(error)
      }));
    },
    preserveFailed: async (stage, error) => {
      const recovery = await recoveryPromise;

      if (!recovery) {
        return;
      }

      await Promise.allSettled(pendingActions);
      const savedSize = await recovery.savedAudio;
      markRecoveryFailed({
        id: recovery.run.id,
        stage: savedSize === null ? 'audioSave' : stage,
        message: errorMessage(
          savedSize === null
            ? 'Saywright could not save recovery audio for this failed recording.'
            : error
        )
      });
    }
  };
}

async function hasRecoveryAudio(run: StoredRecoveryRun): Promise<boolean> {
  if (run.audioSizeBytes !== null) {
    return true;
  }

  try {
    const details = await stat(run.audioPath);
    updateRecoveryAudioSize(run.id, details.size);
    return details.isFile();
  } catch {
    return false;
  }
}

function safeMarkRecoveryFailed(
  id: string,
  stage: DictationFailureStage,
  error: unknown
): void {
  safeRecoveryAction(() =>
    markRecoveryFailed({
      id,
      stage,
      message: errorMessage(error)
    })
  );
}

function safeRecoveryAction(action: () => void): void {
  try {
    action();
  } catch (error) {
    console.warn('Unable to update recovery recording.', error);
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error || 'Something went wrong.');
}
