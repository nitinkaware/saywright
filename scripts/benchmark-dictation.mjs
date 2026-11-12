import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadProductionHarness } from './production-harness.mjs';
import electronPath from 'electron';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const value = (name) => args[args.indexOf(name) + 1];
if (args.includes('--help')) {
  console.log('Usage: npm run benchmark:dictation -- [--settings PATH] [--audio PATH --duration-ms MS] [--runs 3] [--compare --baseline-ref REF] [--capture]');
  console.log('Uses OPENAI_API_KEY or the explicitly supplied settings file. Makes paid API calls.');
  console.log('Without --audio, macOS generates a synthetic spoken fixture. No personal audio is read.');
  process.exit(0);
}
const settings = args.includes('--settings') ? JSON.parse(await readFile(value('--settings'), 'utf8')) : {};
const apiKey = process.env.OPENAI_API_KEY || settings.apiKey;
if (!apiKey) throw new Error('Set OPENAI_API_KEY or supply --settings with the app settings path.');
const runs = Number(args.includes('--runs') ? value('--runs') : 3);
if (!Number.isInteger(runs) || runs < 1 || runs > 20) throw new Error('--runs must be between 1 and 20.');

const temporary = await mkdtemp(join(tmpdir(), 'dictation-benchmark-'));
const harness = await loadProductionHarness();
const baselineRef = args.includes('--baseline-ref') ? value('--baseline-ref') : 'HEAD';
const previousHarness = args.includes('--compare') ? await loadProductionHarness({ revision: baselineRef }) : null;
try {
  let audioPath;
  let audioDurationMs;
  if (args.includes('--audio')) {
    audioPath = value('--audio');
    audioDurationMs = Number(value('--duration-ms'));
    if (!args.includes('--duration-ms') || !Number.isFinite(audioDurationMs) || audioDurationMs <= 0) {
      throw new Error('Provide --duration-ms with --audio for accurate cost estimates.');
    }
  } else {
    if (process.platform !== 'darwin') throw new Error('Provide --audio and --duration-ms on this platform.');
    const aiff = join(temporary, 'speech.aiff');
    audioPath = join(temporary, 'speech.wav');
    execFileSync('say', ['-r', '175', '-o', aiff,
      'I think we should wait until tomorrow before releasing version two point three. First, check the login error. Second, confirm that the member sync preserves the account ID. Can you send the results to Sam?']);
    execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@24000', '-c', '1', aiff, audioPath]);
    const wav = await readFile(audioPath);
    // The macOS WAV writer may add chunks before data.
    let offset = 12;
    while (offset + 8 <= wav.length) {
      const size = wav.readUInt32LE(offset + 4);
      if (wav.toString('ascii', offset, offset + 4) === 'data') {
        audioDurationMs = size / (24000 * 2) * 1000;
        break;
      }
      offset += 8 + size + (size % 2);
    }
    if (!audioDurationMs) throw new Error('Cannot determine fixture duration.');
  }
  if (args.includes('--capture')) {
    if (!audioPath.endsWith('.wav')) throw new Error('--capture requires a WAV fixture.');
    const encoded = join(temporary, 'speech.webm');
    const output = execFileSync(electronPath, [fileURLToPath(new URL('./encode-benchmark-audio.mjs', import.meta.url)), audioPath, encoded],
      { encoding: 'utf8', timeout: Math.ceil(audioDurationMs) + 30000 });
    console.log(output.trim());
    audioPath = encoded;
  }
  const audio = await readFile(audioPath);
  const extension = audioPath.split('.').pop().toLowerCase();
  const mimeType = { wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', webm: 'audio/webm' }[extension];
  if (!mimeType) throw new Error('Use WAV, MP3, M4A, MP4, or WebM audio.');
  const { runTranscriptionAndCleanup } = await harness.importModule('src/main/openaiPipeline.ts');
  const previousPipeline = previousHarness ? await previousHarness.importModule('src/main/openaiPipeline.ts') : null;
  const { estimateUsage } = await harness.importModule('src/main/usageEstimator.ts');
  const registry = await harness.importModule('src/shared/modelRegistry.ts');
  const candidates = [{ name: 'current', transcriptionModel: registry.DEFAULT_TRANSCRIPTION_MODEL, cleanupModel: registry.DEFAULT_CLEANUP_MODEL }];
  if (args.includes('--compare')) candidates.unshift({ name: 'previous', transcriptionModel: 'whisper-1', cleanupModel: 'gpt-5.4-mini' });
  const measurements = [];
  for (let run = 1; run <= runs; run++) {
    // Alternate ordering to reduce warm-connection/order bias.
    for (const candidate of run % 2 ? candidates : [...candidates].reverse()) {
      const started = performance.now();
      let transcriptionMs;
      const pipeline = candidate.name === 'previous' ? previousPipeline.runTranscriptionAndCleanup : runTranscriptionAndCleanup;
      const result = await pipeline({
        apiKey, audioBuffer: audio.buffer.slice(audio.byteOffset, audio.byteOffset + audio.byteLength),
        audioDurationMs, mimeType, ...candidate, cleanupStyle: 'default'
      }, { afterTranscribe: () => { transcriptionMs = performance.now() - started; } });
      if (!args.includes('--audio')) {
        for (const text of [result.rawText, result.cleanedText]) {
          for (const phrase of [/I think/i, /tomorrow/i, /2\.3/, /login error/i, /member sync/i, /account ID/i, /Sam\?/i]) {
            if (!phrase.test(text)) throw new Error(`${candidate.name} dropped fixture content: ${phrase}`);
          }
        }
      }
      const totalMs = performance.now() - started;
      const estimate = estimateUsage({ audioDurationMs, ...candidate,
        cleanupInputTokens: result.cleanupUsage.inputTokens, cleanupOutputTokens: result.cleanupUsage.outputTokens });
      const measurement = { name: candidate.name, run, transcriptionModel: candidate.transcriptionModel,
        cleanupModel: candidate.cleanupModel, transcriptionMs: Math.round(transcriptionMs),
        cleanupMs: Math.round(totalMs - transcriptionMs), totalMs: Math.round(totalMs),
        estimatedCostUsd: estimate.estimatedTotalCostUsd, outputWords: result.cleanedText.split(/\s+/).length };
      measurements.push(measurement);
      console.log(JSON.stringify(measurement));
      if (run === 1) console.log(JSON.stringify({ name: candidate.name, rawText: result.rawText, cleanedText: result.cleanedText }));
    }
  }
  for (const candidate of candidates) {
    const samples = measurements.filter((m) => m.name === candidate.name);
    const median = (key) => {
      const sorted = samples.map((m) => m[key]).sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    };
    console.log(JSON.stringify({ summary: candidate.name, runs, audioDurationMs: Math.round(audioDurationMs),
      medianTranscriptionMs: median('transcriptionMs'), medianCleanupMs: median('cleanupMs'), medianTotalMs: median('totalMs') }));
  }
} finally {
  await harness.dispose();
  await previousHarness?.dispose();
  await rm(temporary, { recursive: true, force: true });
}
