import type { AudioTap } from './audioRecorder';
import workletUrl from './pcmWorklet.js?url';

export async function startLiveAudioTap(input: Promise<MediaStream>, signal: AbortSignal): Promise<AudioTap | undefined> {
  const bridge = window.saywright;
  let liveId: string | null = null;
  let audioContext: AudioContext | undefined;
  let discarded = false;
  const discard = () => {
    if (discarded) return;
    discarded = true;
    if (liveId) bridge.discardLiveTranscription(liveId);
    void audioContext?.close().catch(() => {});
  };
  if (signal.aborted) return;

  const session = bridge.beginLiveTranscription().catch(() => null).then(async (id) => {
    if (!id) return;
    if (discarded) {
      bridge.discardLiveTranscription(id);
      return;
    }
    liveId = id;
    const context = new AudioContext({ sampleRate: 24000 });
    audioContext = context;
    await context.audioWorklet.addModule(workletUrl);
    return { id, context };
  });
  signal.addEventListener('abort', discard, { once: true });
  try {
    const [stream, prepared] = await Promise.all([input, session]);
    if (!prepared || signal.aborted) return;
    const { id, context } = prepared;
    const source = context.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(context, 'dictation-pcm', {
      channelCount: 1, channelCountMode: 'explicit'
    });
    source.connect(node).connect(context.destination);
    let flush: (() => void) | undefined;
    node.port.onmessage = ({ data }: MessageEvent<ArrayBuffer | 'finished'>) => {
      if (data === 'finished') flush?.();
      else bridge.appendLiveAudio(id, data);
    };
    await context.resume();
    if (signal.aborted) return;

    return {
      id,
      async finish(sendTail) {
        if (sendTail) {
          await new Promise<void>((resolve) => {
            const timeout = window.setTimeout(() => {
              bridge.discardLiveTranscription(id);
              resolve();
            }, 250);
            flush = () => {
              window.clearTimeout(timeout);
              resolve();
            };
            node.port.postMessage('finish');
          });
        } else {
          bridge.discardLiveTranscription(id);
        }
        node.port.close();
        node.disconnect();
        source.disconnect();
        void context?.close().catch(() => {});
      }
    };
  } catch {
    discard();
  } finally {
    signal.removeEventListener('abort', discard);
  }
}
