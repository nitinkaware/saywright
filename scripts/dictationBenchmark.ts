import { app, BrowserWindow, type WebContents } from 'electron';
import { appendFile, readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import type { DictationRunResult } from '../src/shared/dictation';
import { DEFAULT_CLEANUP_MODEL, GROQ_CLEANUP_MODEL, LIVE_TRANSCRIPTION_USD_PER_MINUTE } from '../src/shared/modelRegistry';
import type { AppState } from '../src/main/appState';
import { deliverCleanedText, pasteIntoActiveApp } from '../src/main/delivery';
import type { DictationEvent, DictationProfile } from '../src/main/ipc/dictation';
import type { LiveTranscript } from '../src/main/liveTranscription';
import { sendRecorderCommand } from '../src/main/windows/mainWindow';

const liveLuna = { name: 'live-filter-off', cleanupTier: 'priority', noiseReduction: false } as const;
const variants = [
  { name: 'before', cleanupTier: 'default' },
  { name: 'cleanup-fast', cleanupTier: 'priority' },
  liveLuna,
  { name: 'live-filter-on', cleanupTier: 'priority', noiseReduction: true }
] as const;

const cleanupVariants = [
  liveLuna,
  { name: 'live-groq', cleanupModel: GROQ_CLEANUP_MODEL, cleanupTier: undefined, noiseReduction: false }
] as const;

type Variant = (typeof variants)[number] | (typeof cleanupVariants)[number];

interface Trial {
  variant: Variant;
  start: number;
  stop?: number;
  rawAt?: number;
  cleanupAt?: number;
  deliveryAt?: number;
  rawText?: string;
  live?: LiveTranscript;
  servedTier?: string;
  result?: DictationRunResult;
}

interface PasteObservation {
  at: number | null;
  count: number;
  text: string;
}

export function createDictationBenchmark(): DictationBenchmark {
  const audio = process.env.SAYWRIGHT_BENCHMARK_AUDIO;

  const profile = process.env.SAYWRIGHT_BENCHMARK_PROFILE;
  const output = process.env.SAYWRIGHT_BENCHMARK_OUTPUT;
  const runs = Number(process.env.SAYWRIGHT_BENCHMARK_RUNS);
  if (!audio || !profile || !output || !Number.isInteger(runs) || runs < 1 || runs > 20 || !process.env.OPENAI_API_KEY) {
    throw new Error('Launch the benchmark using npm run benchmark:live.');
  }
  app.setPath('userData', profile);
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  const delivery = process.env.SAYWRIGHT_BENCHMARK_DELIVERY === 'electron' ? 'electron' : 'native';
  const compareGroq = process.env.SAYWRIGHT_BENCHMARK_GROQ === '1';
  return new DictationBenchmark(audio, output, runs, delivery, compareGroq ? cleanupVariants : variants);
}

export class DictationBenchmark {
  private trial?: Trial;
  private target?: BrowserWindow;

  constructor(
    private audio: string, private output: string, private runs: number,
    private delivery: 'native' | 'electron', private variants: readonly Variant[]
  ) {}

  get profile(): DictationProfile {
    const variant = this.trial?.variant;
    return variant && 'noiseReduction' in variant
      ? { mode: 'live', noiseReduction: variant.noiseReduction, cleanupTier: variant.cleanupTier }
      : { mode: 'file', cleanupTier: variant?.cleanupTier };
  }

  async paste(): Promise<void> {
    if (!this.target || this.target.isDestroyed()) throw new Error('The paste target is unavailable.');
    if (this.delivery === 'electron') {
      this.target.webContents.paste();
    } else {
      if (!this.target.isFocused()) throw new Error('The paste target lost focus.');
      await pasteIntoActiveApp();
    }
  }

  observe(event: DictationEvent): void {
    const trial = this.trial;
    if (!trial) return;
    switch (event.kind) {
      case 'phase':
        if (event.phase === 'cleaning') trial.cleanupAt = Date.now();
        if (event.phase === 'delivering') trial.deliveryAt = Date.now();
        break;
      case 'transcribed':
        trial.rawAt = Date.now();
        trial.rawText = event.rawText;
        trial.live = event.source.live;
        break;
      case 'completed':
        trial.result = event.result;
        trial.servedTier = event.cleanupUsage.serviceTier;
        break;
    }
  }

  async run(state: AppState): Promise<void> {
    const recorder = state.mainWindow;
    if (!recorder) throw new Error('The recorder window is unavailable.');
    recorder.webContents.setBackgroundThrottling(false);
    await waitFor(() => state.latestOverlayState !== null, 10000, 'Recorder did not initialize.');
    const duration = await this.prepareReplay(recorder.webContents);

    state.settings.returnBehavior = 'autoPaste';
    state.groqApiKey = process.env.GROQ_API_KEY?.trim() ?? '';
    const target = new BrowserWindow({
      title: 'Saywright Benchmark Paste Target',
      width: 520, height: 260,
      webPreferences: { backgroundThrottling: false }
    });
    this.target = target;
    await target.loadURL('data:text/html,' + encodeURIComponent(`
      <meta charset="utf-8"><title>Saywright Benchmark Paste Target</title>
      <textarea autofocus aria-label="Paste target" style="width:98%;height:90vh"></textarea>
      <script>
        const field = document.querySelector('textarea');
        window.observation = { at: null, count: 0, text: '' };
        field.addEventListener('paste', () => window.observation.count++);
        field.addEventListener('input', () => {
          window.observation.at ??= Date.now();
          window.observation.text = field.value;
        });
        window.resetTarget = () => {
          field.value = '';
          window.observation = { at: null, count: 0, text: '' };
          field.focus();
        };
      </script>`));
    recorder.hide();
    target.show();
    app.focus({ steal: true });
    target.focus();
    target.webContents.focus();
    await target.webContents.executeJavaScript('window.resetTarget()');

    try {
      if (this.delivery === 'native') {
        await waitFor(() => target.isFocused(), 5000, 'The benchmark paste target could not get focus.');
      }
      const checkText = 'Saywright paste check';
      const check = await deliverCleanedText(checkText, 'autoPaste', () => this.paste());
      const observed = await this.observePaste(check.pasted);
      if (!check.pasted || observed.count !== 1 || observed.text !== checkText) {
        throw new Error(`Paste preflight failed for ${this.delivery} delivery (received ${observed.count} paste events).`);
      }

      console.log(`Benchmarking ${duration.toFixed(2)}s of audio with ${this.delivery} paste.`);
      if (this.delivery === 'native') console.log('Keep the paste target focused.');
      for (let round = 0; round < this.runs; round++) {
        for (let index = 0; index < this.variants.length; index++) {
          const variant = this.variants[(round + index) % this.variants.length];
          await this.measure(state, recorder.webContents, variant, round + 1, duration);
        }
      }
    } finally {
      target.destroy();
    }
  }

  private async prepareReplay(recorder: WebContents): Promise<number> {
    const bytes = (await readFile(this.audio)).toString('base64');
    return recorder.executeJavaScript(`(async () => {
      const context = new AudioContext({ sampleRate: 24000 });
      const bytes = Uint8Array.from(atob(${JSON.stringify(bytes)}), char => char.charCodeAt(0));
      const fixture = await context.decodeAudioData(bytes.buffer);
      let destination;
      navigator.mediaDevices.getUserMedia = async () => {
        destination = context.createMediaStreamDestination();
        return destination.stream;
      };
      window.playBenchmarkClip = async () => {
        if (!destination) throw new Error('Recorder did not request audio.');
        await context.resume();
        const source = context.createBufferSource();
        source.buffer = fixture;
        source.connect(destination);
        return new Promise(resolve => {
          source.onended = () => {
            source.disconnect();
            resolve();
          };
          source.start();
        });
      };
      return fixture.duration;
    })()`);
  }

  private async observePaste(expected: boolean): Promise<PasteObservation> {
    const target = this.target!.webContents;
    return target.executeJavaScript(`(async () => {
      const deadline = Date.now() + 1000;
      while (${expected} && window.observation.at === null && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 15));
      }
      return window.observation;
    })()`);
  }

  private async measure(
    state: AppState, recorder: WebContents, variant: Variant, round: number, duration: number
  ): Promise<void> {
    if (this.delivery === 'native' && !this.target!.isFocused()) {
      throw new Error('The paste target lost focus before a trial started.');
    }
    await this.target!.webContents.executeJavaScript('window.resetTarget()');
    state.settings.cleanupModel = 'cleanupModel' in variant ? variant.cleanupModel : DEFAULT_CLEANUP_MODEL;
    recorder.send('settings:changed', {
      settings: state.settings,
      dictationShortcutRegistered: state.dictationShortcutRegistered
    });
    const trial: Trial = { variant, start: Date.now() };
    this.trial = trial;
    sendRecorderCommand(state, 'recorder:toggle-from-shortcut');
    await waitFor(() => state.recorderState === 'recording', 10000, 'Recording did not start.');
    await recorder.executeJavaScript('window.playBenchmarkClip()');
    trial.stop = Date.now();
    sendRecorderCommand(state, 'recorder:toggle-from-shortcut');
    await waitFor(() => ['done', 'error'].includes(state.recorderState), 60000, 'Dictation did not finish.');

    const result = trial.result;
    const paste = await this.observePaste(result?.delivery.pasted ?? false);
    const passed = Boolean(result?.delivery.pasted && paste.count === 1 && paste.text === result.cleanedText);
    const live = trial.live;
    const fallback = live && 'reason' in live ? live.reason : undefined;
    const [history] = result?.history ?? [];
    const extraLiveCost = fallback && live ? live.audioMs / 60000 * LIVE_TRANSCRIPTION_USD_PER_MINUTE : 0;
    const sample = {
      variant: variant.name,
      cleanupModel: state.settings.cleanupModel,
      delivery: this.delivery,
      round,
      fixtureMs: Math.round(duration * 1000),
      pasteVerified: passed,
      pasteCount: paste.count,
      startToPasteMs: passed && paste.at !== null ? paste.at - trial.start : null,
      stopToPasteMs: passed && paste.at !== null ? paste.at - trial.stop : null,
      stopToTranscriptMs: trial.rawAt === undefined ? null : trial.rawAt - trial.stop,
      cleanupMs: elapsed(trial.cleanupAt, trial.deliveryAt),
      deliveryMs: passed && paste.at !== null ? elapsed(trial.deliveryAt, paste.at) : null,
      requestedTier: variant.cleanupTier,
      servedTier: trial.servedTier,
      firstLiveDeltaMs: live && 'text' in live && live.firstDeltaAt !== undefined
        ? Math.round(performance.timeOrigin + live.firstDeltaAt - trial.start) : null,
      streamedAudioMs: live?.audioMs,
      fallback,
      estimatedCostUsd: history?.estimatedTotalCostUsd != null
        ? history.estimatedTotalCostUsd + extraLiveCost : null,
      rawText: trial.rawText,
      cleanedText: result?.cleanedText,
      error: passed ? undefined : result?.delivery.message ?? state.latestOverlayState?.statusMessage
    };
    await appendFile(this.output, JSON.stringify(sample) + '\n', { mode: 0o600 });
    console.log(`Trial ${round} ${variant.name}: ${passed ? `${sample.stopToPasteMs} ms` : 'paste unverified'}${fallback ? ` (fallback: ${fallback})` : ''}`);
    this.trial = undefined;
  }
}

function elapsed(start: number | undefined, end: number | undefined): number | null {
  return start === undefined || end === undefined ? null : end - start;
}

async function waitFor(predicate: () => boolean, timeoutMs: number, error: string): Promise<void> {
  const deadline = performance.now() + timeoutMs;
  while (!predicate()) {
    if (performance.now() >= deadline) throw new Error(error);
    await delay(15);
  }
}
