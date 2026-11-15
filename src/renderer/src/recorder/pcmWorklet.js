class DictationPcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(2400);
    this.length = 0;
    this.finished = false;
    this.port.onmessage = () => {
      this.finished = true;
      this.emitChunk();
      this.port.postMessage('finished');
    };
  }

  process(inputs) {
    const samples = inputs[0]?.[0];
    if (this.finished || !samples) return !this.finished;

    for (const sample of samples) {
      const clamped = Math.max(-1, Math.min(sample, 1));
      this.samples[this.length++] = clamped * (clamped < 0 ? 32768 : 32767);
      if (this.length === this.samples.length) this.emitChunk();
    }
    return true;
  }

  emitChunk() {
    if (this.length === 0) return;
    const { buffer } = this.samples.slice(0, this.length);
    this.port.postMessage(buffer, [buffer]);
    this.length = 0;
  }
}

registerProcessor('dictation-pcm', DictationPcmCapture);
