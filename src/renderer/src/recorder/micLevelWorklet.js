class DictationLevel extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samplesPerLevel = Math.round(sampleRate / 20);
    this.samples = 0;
    this.sumSquares = 0;
  }

  process([input]) {
    const channel = input?.[0];
    if (!channel) return true;

    for (const sample of channel) {
      this.sumSquares += sample * sample;
      if (++this.samples === this.samplesPerLevel) {
        const rms = Math.sqrt(this.sumSquares / this.samples);
        const decibels = 20 * Math.log10(Math.max(rms, 0.00001));
        this.port.postMessage(Math.max(0, Math.min(1, (decibels + 54) / 36)));
        this.samples = 0;
        this.sumSquares = 0;
      }
    }

    return true;
  }
}

registerProcessor('dictation-level', DictationLevel);
