import { useCallback, useEffect, useRef } from 'react';
import type { RecorderSnapshot } from '../state/appStore';
import { useAppStore } from '../state/appStore';

export interface RecorderControls {
  toggleRecording: () => Promise<void>;
  cancelRecording: () => void;
  copyCleanedText: () => Promise<void>;
}

function preferredMimeType(): string {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

function formatDuration(elapsedMs: number): string {
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const minutes = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const seconds = String(elapsedSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function useRecorder(): RecorderControls {
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordingStartedAtRef = useRef(0);
  const timerHandleRef = useRef<number | undefined>(undefined);
  const shouldProcessRef = useRef(false);
  const activeMimeTypeRef = useRef('');

  const applyRecorderSnapshot = useAppStore((s) => s.applyRecorderSnapshot);
  const setTimer = useAppStore((s) => s.setTimer);
  const setCleanedText = useAppStore((s) => s.setCleanedText);
  const setHistory = useAppStore((s) => s.setHistory);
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

  const updateTimer = useCallback(() => {
    const duration = formatDuration(Date.now() - recordingStartedAtRef.current);
    setTimer(duration);
  }, [setTimer]);

  const processRecording = useCallback(async () => {
    const { settings } = useAppStore.getState();

    try {
      const audioBlob = new Blob(chunksRef.current, { type: activeMimeTypeRef.current || 'audio/webm' });
      const audioBuffer = await audioBlob.arrayBuffer();
      const transcriptionModel = settings.transcriptionModel.trim() || 'whisper-1';
      const cleanupModel = settings.cleanupModel.trim() || 'gpt-5.4-mini';

      commitSnapshot({
        recorderState: 'processing',
        message: 'Transcribing audio...',
        processingPhase: 'transcribing'
      });

      const { rawText } = await window.wisper.transcribeDictation({
        apiKey: settings.apiKey,
        audioBuffer,
        mimeType: audioBlob.type,
        transcriptionModel
      });

      commitSnapshot({
        recorderState: 'processing',
        message: 'Cleaning up text...',
        processingPhase: 'cleaning'
      });

      const { cleanedText } = await window.wisper.cleanupDictation({
        apiKey: settings.apiKey,
        rawText,
        cleanupModel
      });

      const completion = await window.wisper.completeDictation(
        cleanedText,
        settings.returnBehavior === 'autoPaste' ? 'autoPaste' : 'copy'
      );

      setCleanedText(cleanedText, true);
      setHistory(completion.history);
      commitSnapshot({
        recorderState: 'done',
        message: completion.delivery.message,
        processingPhase: 'idle'
      });
    } catch (error) {
      console.error(error);
      commitSnapshot({
        recorderState: 'error',
        message: error instanceof Error ? error.message : 'Something went wrong.',
        processingPhase: 'idle'
      });
    }
  }, [commitSnapshot, setCleanedText, setHistory]);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      shouldProcessRef.current = true;
      activeMimeTypeRef.current = preferredMimeType();
      const recorder = activeMimeTypeRef.current
        ? new MediaRecorder(stream, { mimeType: activeMimeTypeRef.current })
        : new MediaRecorder(stream);

      recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      });

      recorder.addEventListener('stop', () => {
        stream.getTracks().forEach((track) => track.stop());

        if (shouldProcessRef.current) {
          void processRecording();
        }
      });

      recorderRef.current = recorder;
      recorder.start();
      recordingStartedAtRef.current = Date.now();
      timerHandleRef.current = window.setInterval(updateTimer, 250);
      commitSnapshot({
        recorderState: 'recording',
        message: 'Recording...',
        processingPhase: 'idle'
      });
    } catch (error) {
      commitSnapshot({
        recorderState: 'error',
        message: error instanceof Error ? error.message : 'Something went wrong.',
        processingPhase: 'idle'
      });
    }
  }, [commitSnapshot, processRecording, updateTimer]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;

    if (!recorder || recorder.state === 'inactive') {
      return;
    }

    const lastRecordingDuration = formatDuration(Date.now() - recordingStartedAtRef.current);
    commitSnapshot({
      recorderState: 'processing',
      message: 'Processing audio...',
      processingPhase: 'transcribing',
      lastRecordingDuration
    });
    recorder.stop();
    window.clearInterval(timerHandleRef.current);
  }, [commitSnapshot]);

  const cancelRecording = useCallback(() => {
    shouldProcessRef.current = false;

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }

    chunksRef.current = [];
    window.clearInterval(timerHandleRef.current);
    commitSnapshot({
      recorderState: 'idle',
      message: 'Recording canceled.',
      processingPhase: 'idle',
      timer: '00:00'
    });
  }, [commitSnapshot]);

  const toggleRecording = useCallback(async () => {
    const { recorderState } = useAppStore.getState();

    if (recorderState === 'recording') {
      stopRecording();
      return;
    }

    if (recorderState === 'processing') {
      return;
    }

    await startRecording();
  }, [startRecording, stopRecording]);

  const copyCleanedText = useCallback(async () => {
    const cleanedText = useAppStore.getState().cleanedText.trim();

    if (!cleanedText) {
      return;
    }

    await window.wisper.writeClipboard(cleanedText);
    setMessage('Cleaned text copied again.');
  }, [setMessage]);

  useEffect(() => {
    const unsubscribeToggle = window.wisper.onToggleFromShortcut(() => {
      void toggleRecording();
    });

    const unsubscribeCancel = window.wisper.onCancelFromOverlay(() => {
      if (useAppStore.getState().recorderState === 'recording') {
        cancelRecording();
      }
    });

    return () => {
      unsubscribeToggle();
      unsubscribeCancel();
    };
  }, [cancelRecording, toggleRecording]);

  return { toggleRecording, cancelRecording, copyCleanedText };
}
