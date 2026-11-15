import type { AudioTap } from './audioRecorder';
import workletUrl from './pcmWorklet.js?url';

export async function startLiveAudioTap(stream: MediaStream, signal: AbortSignal): Promise<AudioTap | undefined> {
  const bridge = window.saywright;
  const id = await bridge.beginLiveTranscription().catch(() => null);
  if (!id) return;

  let context: AudioContext | undefined;
  const discard = () => {
    bridge.discardLiveTranscription(id);
    void context?.close().catch(() => {});
  };
  if (signal.aborted) {
    discard();
    return;
  }
  signal.addEventListener('abort', discard, { once: true });
  try {
    context = new AudioContext({ sampleRate: 24000 });
    await context.audioWorklet.addModule(workletUrl);
    if (signal.aborted) return;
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
