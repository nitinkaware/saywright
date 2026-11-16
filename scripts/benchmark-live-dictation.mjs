import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdtemp, open, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  audio: { type: 'string' },
  settings: { type: 'string' },
  output: { type: 'string' },
  reference: { type: 'string' },
  delivery: { type: 'string', default: 'native' },
  runs: { type: 'string', default: '10' },
  'compare-groq': { type: 'boolean' },
  help: { type: 'boolean' }
} });

if (values.help) {
  console.log('Run npm run build:benchmark first, then npm run benchmark:live -- --audio /path/to/clip.wav [--settings /path/to/settings.json] [--output /path/to/results.jsonl] [--reference /path/to/reference.txt] [--delivery native|electron] [--runs 10] [--compare-groq]');
  console.log('Sends the excerpt to OpenAI and pastes into a dedicated window. --compare-groq also sends the transcript to Groq and requires GROQ_API_KEY. Keep the target window focused.');
  process.exit(0);
}

const runs = Number(values.runs);
if (!values.audio || !Number.isInteger(runs) || runs < 1 || runs > 20) {
  throw new Error('Provide --audio and a run count from 1 through 20.');
}
if (!['native', 'electron'].includes(values.delivery)) {
  throw new Error('--delivery must be native or electron.');
}

const audio = resolve(values.audio);
await access(audio, constants.R_OK);
const entry = resolve('out/benchmark/main/benchmarkApp.js');
await access(entry, constants.R_OK);
const key = process.env.OPENAI_API_KEY || (values.settings
  ? JSON.parse(await readFile(values.settings, 'utf8')).apiKey : undefined);
if (typeof key !== 'string' || !key.trim()) {
  throw new Error('Set OPENAI_API_KEY or pass --settings.');
}
if (values['compare-groq'] && !process.env.GROQ_API_KEY?.trim()) {
  throw new Error('Set GROQ_API_KEY for --compare-groq.');
}
const reference = values.reference && await readFile(values.reference, 'utf8');
const { default: electron } = await import('electron');

const temp = await mkdtemp(join(tmpdir(), 'saywright-live-'));
const output = values.output ? resolve(values.output) : join(temp, 'results.jsonl');
const profile = await mkdtemp(join(temp, 'profile-'));
const { ELECTRON_RUN_AS_NODE: _node, ELECTRON_RENDERER_URL: _renderer, ...environment } = process.env;

try {
  // Refuse to append a new benchmark to an existing report.
  await (await open(output, 'wx', 0o600)).close();
  console.log(`Writing per-trial timings and transcripts to ${output}`);
  const child = spawn(electron, [entry], {
    stdio: 'inherit',
    env: {
      ...environment,
      OPENAI_API_KEY: key.trim(),
      SAYWRIGHT_BENCHMARK_AUDIO: audio,
      SAYWRIGHT_BENCHMARK_PROFILE: profile,
      SAYWRIGHT_BENCHMARK_OUTPUT: output,
      SAYWRIGHT_BENCHMARK_DELIVERY: values.delivery,
      SAYWRIGHT_BENCHMARK_GROQ: values['compare-groq'] ? '1' : '0',
      SAYWRIGHT_BENCHMARK_RUNS: String(runs)
    }
  });
  const stop = () => child.kill();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  let code;
  try {
    code = await new Promise((resolveExit, reject) => {
      child.once('error', reject);
      child.once('exit', resolveExit);
    });
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
  const samples = (await readFile(output, 'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);
  for (const variant of new Set(samples.map((sample) => sample.variant))) {
    const all = samples.filter((sample) => sample.variant === variant);
    const passed = all.filter((sample) => sample.pasteVerified && !sample.fallback);
    const latency = passed.map((sample) => sample.stopToPasteMs);
    console.log(JSON.stringify({
      variant, delivery: values.delivery, completed: all.length, valid: passed.length,
      fallbacks: all.filter((sample) => sample.fallback).length,
      unverifiedPastes: all.filter((sample) => !sample.pasteVerified).length,
      medianStopToPasteMs: median(latency), slowestStopToPasteMs: latency.length ? Math.max(...latency) : null,
      medianStartToPasteMs: median(passed.map((sample) => sample.startToPasteMs)),
      medianStopToTranscriptMs: median(passed.map((sample) => sample.stopToTranscriptMs)),
      medianCleanupMs: median(passed.map((sample) => sample.cleanupMs)),
      slowestCleanupMs: passed.length ? Math.max(...passed.map((sample) => sample.cleanupMs)) : null,
      medianDeliveryMs: median(passed.map((sample) => sample.deliveryMs)),
      servedTiers: [...new Set(passed.map((sample) => sample.servedTier ?? 'unreported'))],
      estimatedCostUsd: all.reduce((total, sample) => total + (sample.estimatedCostUsd ?? 0), 0),
      ...(reference && { medianWordErrorRate: median(passed.map((sample) => wordErrorRate(reference, sample.rawText))) })
    }));
  }
  if (code !== 0 || samples.length !== (values['compare-groq'] ? 2 : 4) * runs ||
    samples.some((sample) => !sample.pasteVerified || sample.fallback)) {
    process.exitCode = 1;
  }
} finally {
  await rm(profile, { recursive: true, force: true });
  if (values.output) await rm(temp, { recursive: true, force: true });
}

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (!sorted.length) return null;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function wordErrorRate(reference, transcript) {
  const words = (value) => value.normalize('NFKC').toLowerCase()
    .replace(/[’']/gu, '').match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const expected = words(reference);
  if (!expected.length || !transcript) return null;
  const actual = words(transcript);
  let previous = Array.from({ length: actual.length + 1 }, (_, index) => index);
  for (const [index, expectedWord] of expected.entries()) {
    const row = [index + 1];
    for (const [column, actualWord] of actual.entries()) {
      row.push(Math.min(row[column] + 1, previous[column + 1] + 1,
        previous[column] + (actualWord === expectedWord ? 0 : 1)));
    }
    previous = row;
  }
  return previous[actual.length] / expected.length;
}
