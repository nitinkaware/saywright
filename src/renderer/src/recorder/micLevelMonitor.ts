import workletUrl from './micLevelWorklet.js?url';

export function monitorMicLevel(stream: MediaStream, onLevel: (level: number) => void): () => void {
  let context: AudioContext | undefined;
  let meter: AudioWorkletNode | undefined;
  let stopped = false;

  function stop(): void {
    if (stopped) return;
    stopped = true;
    meter?.port.close();
    void context?.close().catch(() => {});
  }

  async function start(): Promise<void> {
    try {
      context = new AudioContext();
      await context.audioWorklet.addModule(workletUrl);
      if (stopped) return;

      const source = context.createMediaStreamSource(stream);
      meter = new AudioWorkletNode(context, 'dictation-level');
      const mute = context.createGain();
      mute.gain.value = 0;
      source.connect(meter).connect(mute).connect(context.destination);
      meter.port.onmessage = ({ data }: MessageEvent<number>) => {
        if (!stopped) onLevel(data);
      };
      await context.resume();
    } catch {
      stop();
    }
  }

  void start();
  return stop;
}
