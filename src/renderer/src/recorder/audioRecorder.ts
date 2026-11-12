export type AudioRecorderEvent =
  | { kind: 'started' }
  | { kind: 'stopped'; audio: Blob; mimeType: string }
  | { kind: 'canceled' };

export interface AudioRecorder {
  start: () => Promise<void>;
  stop: () => void;
  cancel: () => void;
}

function preferredMimeType(): string {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

export function createAudioRecorder(onEvent: (event: AudioRecorderEvent) => void): AudioRecorder {
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let chunks: BlobPart[] = [];
  let mimeType = '';
  let shouldProcess = false;

  return {
    async start() {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: { ideal: 1 } } });
      chunks = [];
      shouldProcess = true;
      mimeType = preferredMimeType();
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });

      recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      });

      recorder.addEventListener('stop', () => {
        stream?.getTracks().forEach((track) => track.stop());
        stream = null;

        if (shouldProcess) {
          onEvent({
            kind: 'stopped',
            audio: new Blob(chunks, { type: mimeType || 'audio/webm' }),
            mimeType: mimeType || 'audio/webm'
          });
        } else {
          onEvent({ kind: 'canceled' });
        }

        recorder = null;
        chunks = [];
      });

      recorder.start();
      onEvent({ kind: 'started' });
    },

    stop() {
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
    },

    cancel() {
      shouldProcess = false;

      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
        return;
      }

      onEvent({ kind: 'canceled' });
    }
  };
}
