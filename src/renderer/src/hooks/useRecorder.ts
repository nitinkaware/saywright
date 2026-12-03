import { useCallback, useEffect, useRef } from 'react';
import {
  formatDictationCompletionMessage,
  type CleanupStyle
} from '../../../shared/dictation';
import type { ActiveProcessingPhase } from '../../../shared/overlay';
import { DEFAULT_CLEANUP_MODEL, DEFAULT_TRANSCRIPTION_MODEL, GROQ_CLEANUP_MODEL } from '../../../shared/modelRegistry';
import { createAudioRecorder, type AudioRecorder } from '../recorder/audioRecorder';
import { startLiveAudioTap } from '../recorder/liveAudioTap';
import { monitorMicLevel } from '../recorder/micLevelMonitor';
import { storeMessageForPhase } from '../recorder/processingPresentation';
import type { RecorderSnapshot } from '../state/appStore';
import { useAppStore } from '../state/appStore';
import { refreshHealthSummary } from './useSettings';

export interface RecorderControls {
  toggleRecording: () => Promise<void>;
  cancelRecording: () => void;
  copyCleanedText: () => Promise<void>;
}

function formatDuration(elapsedMs: number): string {
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const minutes = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const seconds = String(elapsedSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function useRecorder(): RecorderControls {
  const audioRecorderRef = useRef<AudioRecorder | null>(null);
  const recordingStartedAtRef = useRef(0);
  const cleanupStyleRef = useRef<CleanupStyle>('default');
  const timerHandleRef = useRef<number | undefined>(undefined);

  const applyRecorderSnapshot = useAppStore((s) => s.applyRecorderSnapshot);
  const setTimer = useAppStore((s) => s.setTimer);
  const setCleanedText = useAppStore((s) => s.setCleanedText);
  const setHistory = useAppStore((s) => s.setHistory);
  const setRecoveryRuns = useAppStore((s) => s.setRecoveryRuns);
  const setUsageSummary = useAppStore((s) => s.setUsageSummary);
  const setMessage = useAppStore((s) => s.setMessage);

  const commitSnapshot = useCallback(
    (snapshot: RecorderSnapshot) => {
      applyRecorderSnapshot(snapshot);

      if (snapshot.recorderState !== 'recording') {
        window.clearInterval(timerHandleRef.current);
      }
    },
    [applyRecorderSnapshot]
  );

  const beginProcessing = useCallback(() => {
    if (useAppStore.getState().recorderState === 'processing') return;
    commitSnapshot({
      recorderState: 'processing',
      message: storeMessageForPhase('transcribing'),
      processingPhase: 'transcribing',
      lastRecordingDuration: formatDuration(Date.now() - recordingStartedAtRef.current)
    });
  }, [commitSnapshot]);

  const updateTimer = useCallback(() => {
    setTimer(formatDuration(Date.now() - recordingStartedAtRef.current));
  }, [setTimer]);

  const processRecording = useCallback(
    async (audio: Blob, mimeType: string, liveSessionId?: string) => {
      const { settings } = useAppStore.getState();
      const audioDurationMs = Date.now() - recordingStartedAtRef.current;
      const cleanupStyle = cleanupStyleRef.current;

      try {
        const result = await window.saywright.runDictation({
          liveSessionId,
          apiKey: settings.apiKey,
          audioBuffer: await audio.arrayBuffer(),
          audioDurationMs,
          mimeType,
          transcriptionModel: settings.transcriptionModel.trim() || DEFAULT_TRANSCRIPTION_MODEL,
          cleanupModel: settings.cleanupModel.trim() || DEFAULT_CLEANUP_MODEL,
          cleanupStyle
        });

        setCleanedText(result.cleanedText, true);
        setHistory(result.history);
        setRecoveryRuns(result.recoveryRuns);
        setUsageSummary(result.usageSummary);
        void refreshHealthSummary();
        commitSnapshot({
          recorderState: 'done',
          message: formatDictationCompletionMessage(result),
          processingPhase: 'idle'
        });
      } catch (error) {
        if (liveSessionId) window.saywright.discardLiveTranscription(liveSessionId);
        console.error(error);
        void window.saywright.getRecoveryRuns().then(setRecoveryRuns).catch(console.error);
        commitSnapshot({
          recorderState: 'error',
          message: error instanceof Error ? error.message : 'Something went wrong.',
          processingPhase: 'idle'
        });
      }
    },
    [
      commitSnapshot,
      setCleanedText,
      setHistory,
      setRecoveryRuns,
      setUsageSummary
    ]
  );

  const processRecordingRef = useRef(processRecording);
  processRecordingRef.current = processRecording;

  const commitSnapshotRef = useRef(commitSnapshot);
  commitSnapshotRef.current = commitSnapshot;

  const updateTimerRef = useRef(updateTimer);
  updateTimerRef.current = updateTimer;

  useEffect(() => {
    const recorder = createAudioRecorder((event) => {
      if (event.kind === 'started') {
        recordingStartedAtRef.current = Date.now();
        timerHandleRef.current = window.setInterval(() => updateTimerRef.current(), 250);
        commitSnapshotRef.current({
          recorderState: 'recording',
          message: 'Speak now.',
          processingPhase: 'idle',
          timer: '00:00'
        });
        return;
      }

      window.clearInterval(timerHandleRef.current);

      if (event.kind === 'canceled') {
        commitSnapshotRef.current({
          recorderState: 'idle',
          message: 'Recording canceled.',
          processingPhase: 'idle',
          timer: '00:00'
        });
        return;
      }

      beginProcessing();
      void processRecordingRef.current(event.audio, event.mimeType, event.liveSessionId);
    }, startLiveAudioTap, (stream) => monitorMicLevel(stream, window.saywright.updateOverlayLevel));

    audioRecorderRef.current = recorder;

    return () => {
      window.clearInterval(timerHandleRef.current);
      if (recorder.isStarting() || useAppStore.getState().recorderState === 'recording') {
        recorder.cancel();
      }
    };
  }, [beginProcessing]);

  const startRecording = useCallback(
    async (cleanupStyle: CleanupStyle) => {
      const recorder = audioRecorderRef.current;
      if (!recorder) return;
      try {
        cleanupStyleRef.current = cleanupStyle;
        const { settings } = useAppStore.getState();
        commitSnapshot({ recorderState: 'starting', message: 'Preparing microphone…', processingPhase: 'idle' });
        await recorder.start(settings.cleanupModel === GROQ_CLEANUP_MODEL
          ? async () => {
              if (!(await window.saywright.hasGroqApiKey())) {
                throw new Error('Add a Groq API key in Settings to use Qwen cleanup.');
              }
            }
          : undefined);
      } catch (error) {
        commitSnapshot({
          recorderState: 'error',
          message: error instanceof Error ? error.message : 'Something went wrong.',
          processingPhase: 'idle'
        });
      }
    },
    [commitSnapshot]
  );

  const stopRecording = useCallback(() => {
    beginProcessing();
    audioRecorderRef.current?.stop();
  }, [beginProcessing]);

  const cancelRecording = useCallback(() => {
    audioRecorderRef.current?.cancel();
  }, []);

  const toggleRecording = useCallback(async () => {
    const { recorderState, settings } = useAppStore.getState();

    if (audioRecorderRef.current?.isStarting()) {
      cancelRecording();
      return;
    }

    if (recorderState === 'recording') {
      stopRecording();
      return;
    }

    if (recorderState === 'processing') {
      return;
    }

    await startRecording(settings.lastCleanupStyle);
  }, [cancelRecording, startRecording, stopRecording]);

  const copyCleanedText = useCallback(async () => {
    const cleanedText = useAppStore.getState().cleanedText.trim();

    if (!cleanedText) {
      return;
    }

    await window.saywright.writeClipboard(cleanedText);
    setMessage('Cleaned text copied again.');
  }, [setMessage]);

  useEffect(() => {
    const unsubscribePhase = window.saywright.onDictationPhase((phase: ActiveProcessingPhase) => {
      if (useAppStore.getState().recorderState !== 'processing') {
        return;
      }

      commitSnapshot({
        recorderState: 'processing',
        message: storeMessageForPhase(phase),
        processingPhase: phase
      });
    });

    const unsubscribeToggle = window.saywright.onToggleFromShortcut(() => {
      void toggleRecording();
    });

    const unsubscribeCancel = window.saywright.onCancelFromOverlay(() => {
      const { recorderState } = useAppStore.getState();
      if (recorderState === 'starting' || recorderState === 'recording') {
        cancelRecording();
      }
    });

    const unsubscribeStop = window.saywright.onStopFromOverlay(() => {
      if (useAppStore.getState().recorderState === 'recording') stopRecording();
    });

    const handleEscape = (event: KeyboardEvent): void => {
      const { recorderState } = useAppStore.getState();
      if (event.key === 'Escape' && !event.defaultPrevented &&
          (recorderState === 'starting' || recorderState === 'recording')) {
        cancelRecording();
      }
    };
    window.addEventListener('keydown', handleEscape);

    return () => {
      unsubscribePhase();
      unsubscribeToggle();
      unsubscribeCancel();
      unsubscribeStop();
      window.removeEventListener('keydown', handleEscape);
    };
  }, [cancelRecording, commitSnapshot, stopRecording, toggleRecording]);

  return { toggleRecording, cancelRecording, copyCleanedText };
}
