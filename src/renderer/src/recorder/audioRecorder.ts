export type AudioRecorderEvent =
  | { kind: 'started' }
  | { kind: 'stopped'; audio: Blob; mimeType: string; liveSessionId?: string }
  | { kind: 'canceled' };

export interface AudioRecorder {
  start: (beforeCapture?: () => Promise<void>) => Promise<void>;
  stop: () => void;
  cancel: () => void;
  isStarting: () => boolean;
}

export interface AudioTap {
  id: string;
  finish: (sendTail: boolean) => Promise<void>;
}

const LIVE_SETUP_MS = 300;

function preferredMimeType(): string {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

export function createAudioRecorder(
  onEvent: (event: AudioRecorderEvent) => void,
  tapAudio?: (stream: Promise<MediaStream>, signal: AbortSignal) => Promise<AudioTap | undefined>,
  monitorAudio?: (stream: MediaStream) => () => void
): AudioRecorder {
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let chunks: BlobPart[] = [];
  let mimeType = '';
  let shouldProcess = false;
  let starting: AbortController | undefined;
  let audioTap: AudioTap | undefined;
  let stopMonitoring: (() => void) | undefined;

  return {
    async start(beforeCapture) {
      if (recorder || starting) return;
      const attempt = new AbortController();
      starting = attempt;
      try {
        if (beforeCapture) {
          await beforeCapture();
          if (attempt.signal.aborted) return;
        }
        const inputRequest = navigator.mediaDevices.getUserMedia({ audio: { channelCount: { ideal: 1 } } });
        const pendingTap = tapAudio && prepareTap(inputRequest, attempt.signal);
        const input = await inputRequest;
        if (attempt.signal.aborted) {
          input.getTracks().forEach((track) => track.stop());
          await (await pendingTap)?.finish(false);
          return;
        }
        stream = input;
        const tap = await pendingTap;
        if (attempt.signal.aborted) {
          await tap?.finish(false);
          return;
        }
        audioTap = tap;
        startRecorder(stream);
      } catch (error) {
        if (attempt.signal.aborted) return;
        await audioTap?.finish(false);
        audioTap = undefined;
        stream?.getTracks().forEach((track) => track.stop());
        stream = null;
        recorder = null;
        throw error;
      } finally {
        if (starting === attempt) starting = undefined;
      }
    },

    stop: stopCapture,

    cancel() {
      if (!recorder) {
        starting?.abort();
        starting = undefined;
        stream?.getTracks().forEach((track) => track.stop());
        stream = null;
        onEvent({ kind: 'canceled' });
      } else if (recorder.state !== 'inactive') {
        shouldProcess = false;
        stopCapture();
      }
    },

    isStarting: () => starting !== undefined
  };

  function stopCapture(): void {
    if (!recorder || recorder.state === 'inactive') return;
    stopMonitoring?.();
    stopMonitoring = undefined;
    recorder.stop();
  }

  async function prepareTap(input: Promise<MediaStream>, signal: AbortSignal): Promise<AudioTap | undefined> {
    const setup = new AbortController();
    let abort: () => void = () => {};
    const canceled = new Promise<undefined>((resolve) => {
      abort = () => {
        setup.abort();
        resolve(undefined);
      };
      signal.addEventListener('abort', abort, { once: true });
    });
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    // Give the live tap its full setup budget after microphone access is granted.
    void input.then(() => {
      if (!finished && !setup.signal.aborted) timeout = setTimeout(abort, LIVE_SETUP_MS);
    }, abort);
    const pending = Promise.resolve().then(() => tapAudio!(input, setup.signal)).then(async (tap) => {
      if (!setup.signal.aborted) return tap;
      await tap?.finish(false);
    }).catch(() => undefined);
    try {
      return await Promise.race([pending, canceled]);
    } finally {
      finished = true;
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
    }
  }

  function startRecorder(input: MediaStream): void {
    chunks = [];
    shouldProcess = true;
    mimeType = preferredMimeType();
    recorder = mimeType
      ? new MediaRecorder(input, { mimeType, audioBitsPerSecond: 32000 })
      : new MediaRecorder(input, { audioBitsPerSecond: 32000 });

    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });

    recorder.addEventListener('stop', async () => {
      stopMonitoring?.();
      stopMonitoring = undefined;
      const processAudio = shouldProcess;
      let liveSessionId = audioTap?.id;
      try {
        if (audioTap) await audioTap.finish(processAudio);
      } catch {
        liveSessionId = undefined;
      }
      audioTap = undefined;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      recorder = null;

      const audio = processAudio ? new Blob(chunks, { type: mimeType || 'audio/webm' }) : undefined;
      chunks = [];
      onEvent(audio
        ? { kind: 'stopped', audio, mimeType: mimeType || 'audio/webm', ...(liveSessionId && { liveSessionId }) }
        : { kind: 'canceled' });
    });

    recorder.start();
    onEvent({ kind: 'started' });
    stopMonitoring = monitorAudio?.(input);
  }
}
