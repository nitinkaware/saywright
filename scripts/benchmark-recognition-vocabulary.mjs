import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadProductionHarness } from './production-harness.mjs';

const args = process.argv.slice(2);
const value = (flag) => args[args.indexOf(flag) + 1];
if (args.includes('--help')) {
  console.log('Usage: node scripts/benchmark-recognition-vocabulary.mjs [--settings PATH] [--runs 3] [--output PATH]');
  console.log('Makes paid API calls on macOS synthetic audio. Compares the production pipeline with recognition hints off/on; cleanup vocabulary is identical.');
  process.exit(0);
}
const settings = args.includes('--settings') ? JSON.parse(await readFile(value('--settings'), 'utf8')) : {};
const apiKey = process.env.OPENAI_API_KEY || settings.apiKey;
if (!apiKey) throw new Error('Set OPENAI_API_KEY or supply --settings.');
const runs = args.includes('--runs') ? Number(value('--runs')) : 3;
if (!Number.isInteger(runs) || runs < 1 || runs > 10) throw new Error('--runs must be 1–10.');
if (process.platform !== 'darwin') throw new Error('Synthetic fixture generation requires macOS say and afconvert.');
const terms = ['Glofox', 'Saywright', 'Laravel', 'Sanctum', 'Redis', 'NebulaDesk'];
const vocabulary = terms.map((term) => ({ id: term.toLowerCase(), term, enabled: true,
  spokenLike: term === 'Glofox' ? ['glow fox'] : term === 'Saywright' ? ['say right'] : [],
  context: 'Software project', createdAt: '', updatedAt: '' }));
const fixtures = [
  { id: 'product-names', speech: 'I think glow fox member sync is failing. Please check say right tomorrow. Keep the account ID unchanged.',
    expected: ['Glofox', 'Saywright'], facts: ['I think', 'tomorrow', 'account ID'] },
  { id: 'technical-terms', speech: 'Check Laravel Sanctum before clearing Redis. The login error might be related to the token. Do not deploy yet.',
    expected: ['Laravel', 'Sanctum', 'Redis'], facts: ['might', 'token', 'not deploy'] },
  { id: 'ordinary-speech', speech: 'I think we should wait until tomorrow. Please send the meeting notes to Sam. Do not change the account ID.',
    expected: [], facts: ['I think', 'tomorrow', 'Sam', 'account ID', 'not change'] }
];
const normalize = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const contains = (text, term) => ` ${normalize(text)} `.includes(` ${normalize(term)} `);
function score(text, fixture) {
  return {
    correctTerms: fixture.expected.filter((t) => contains(text, t)),
    missingTerms: fixture.expected.filter((t) => !contains(text, t)),
    unspokenTerms: terms.filter((t) => !fixture.expected.includes(t) && contains(text, t)),
    missingFacts: fixture.facts.filter((t) => !contains(text, t))
  };
}
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const temporary = await mkdtemp(join(tmpdir(), 'recognition-vocabulary-'));
const harnesses = [];
const measurements = [];
try {
  const registryHarness = await loadProductionHarness();
  harnesses.push(registryHarness);
  const registry = await registryHarness.importModule('src/shared/modelRegistry.ts');
  const transcriptionModel = settings.transcriptionModel || registry.DEFAULT_TRANSCRIPTION_MODEL;
  const cleanupModel = settings.cleanupModel || registry.DEFAULT_CLEANUP_MODEL;
  const candidates = [];
  for (const enabled of [false, true]) {
    const harness = await loadProductionHarness({ vocabulary, transcriptionHints: enabled });
    harnesses.push(harness);
    const pipeline = await harness.importModule('src/main/openaiPipeline.ts');
    candidates.push({ name: enabled ? 'with-hints' : 'without-hints', pipeline });
  }
  for (const fixture of fixtures) {
    const aiff = join(temporary, `${fixture.id}.aiff`);
    const wav = join(temporary, `${fixture.id}.wav`);
    execFileSync('say', ['-r', '175', '-o', aiff, fixture.speech]);
    execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@24000', '-c', '1', aiff, wav]);
    const audio = await readFile(wav);
    for (let run = 1; run <= runs; run++) {
      for (const candidate of run % 2 ? candidates : [...candidates].reverse()) {
        const started = performance.now();
        let transcriptionMs;
        const result = await candidate.pipeline.runTranscriptionAndCleanup({ apiKey,
          audioBuffer: audio.buffer.slice(audio.byteOffset, audio.byteOffset + audio.byteLength),
          mimeType: 'audio/wav', audioDurationMs: 0, transcriptionModel, cleanupModel, cleanupStyle: 'default'
        }, { afterTranscribe: () => { transcriptionMs = performance.now() - started; } });
        const totalMs = performance.now() - started;
        const row = { fixture: fixture.id, candidate: candidate.name, run,
          transcriptionMs: Math.round(transcriptionMs), cleanupMs: Math.round(totalMs - transcriptionMs),
          totalMs: Math.round(totalMs), rawText: result.rawText, cleanedText: result.cleanedText,
          recognition: score(result.rawText, fixture), final: score(result.cleanedText, fixture), cleanupUsage: result.cleanupUsage };
        measurements.push(row);
        console.log(JSON.stringify(row));
      }
    }
  }
  const summaries = candidates.map(({ name }) => {
    const rows = measurements.filter((r) => r.candidate === name);
    return { candidate: name, requests: rows.length, expectedTermOccurrences: runs * fixtures.reduce((n, fixture) => n + fixture.expected.length, 0),
      recognizedTermOccurrences: rows.reduce((n, r) => n + r.recognition.correctTerms.length, 0),
      finalTermOccurrences: rows.reduce((n, r) => n + r.final.correctTerms.length, 0),
      unspokenRecognitionTerms: rows.reduce((n, r) => n + r.recognition.unspokenTerms.length, 0),
      unspokenFinalTerms: rows.reduce((n, r) => n + r.final.unspokenTerms.length, 0),
      missingRecognitionFacts: rows.reduce((n, r) => n + r.recognition.missingFacts.length, 0),
      missingFinalFacts: rows.reduce((n, r) => n + r.final.missingFacts.length, 0),
      medianTranscriptionMs: median(rows.map((r) => r.transcriptionMs)), medianTotalMs: median(rows.map((r) => r.totalMs)),
      fixtures: fixtures.map((f) => { const samples = rows.filter((r) => r.fixture === f.id); return {
        fixture: f.id, medianTranscriptionMs: median(samples.map((r) => r.transcriptionMs)), medianTotalMs: median(samples.map((r) => r.totalMs)) }; }) };
  });
  const report = { date: new Date().toISOString(), transcriptionModel, cleanupModel, runs, fixtures, vocabulary: terms, summaries, measurements,
    limitations: 'Small synthetic English fixture set with deliberately spoken product-name pronunciations; WAV upload, no microphone, delivery, history, or production recording compression. Keyword detection measures exact spelling, not complete semantic accuracy. Latency includes network variation.' };
  if (args.includes('--output')) await writeFile(value('--output'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ summaries }));
} catch (error) {
  console.error(JSON.stringify({ error: error?.message || 'Benchmark failed', status: error?.status }));
  process.exitCode = 1;
} finally {
  for (const harness of harnesses) await harness.dispose();
  await rm(temporary, { recursive: true, force: true });
}
