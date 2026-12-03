import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadProductionHarness } from './production-harness.mjs';

test('Groq uses a separate credential and recovers from unusable cleanup without another transcription', async (t) => {
  const harness = await loadProductionHarness({ vocabulary: [
    { id: 'glofox', term: 'Glofox', spokenLike: ['glow fox'], context: 'Member sync', enabled: true }
  ] });
  try {
    const { GROQ_CLEANUP_MODEL } = await harness.importModule('src/shared/modelRegistry.ts');
    const { runCleanupOnly } = await harness.importModule('src/main/openaiPipeline.ts');
    const { normalizeSettings } = await harness.importModule('src/main/settingsStore.ts');
    const { estimateUsage } = await harness.importModule('src/main/usageEstimator.ts');
    const { initializeHistoryStore, closeHistoryStore } = await harness.importModule('src/main/historyStore.ts');
    const { listRecoveryRuns } = await harness.importModule('src/main/recoveryStore.ts');
    const { createActiveRecovery, runRecoverablePipeline, retryRecoveryRun } =
      await harness.importModule('src/main/dictationRecovery.ts');
    const rawText = 'um check glow fox and user arrow profile';
    const cleanedText = 'Check Glofox and user->profile.';
    const request = {
      apiKey: 'openai-test-key', groqApiKey: 'groq-test-key',
      cleanupStyle: 'default', cleanupModel: GROQ_CLEANUP_MODEL, rawText
    };
    const groqResponse = (content, finish_reason = 'stop') => Response.json({
      choices: [{ message: { content }, finish_reason }],
      usage: { prompt_tokens: 100, completion_tokens: 25 }
    });
    let response = groqResponse(cleanedText);
    const sent = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      sent.push({ url, authorization: options.headers.Authorization, body: JSON.parse(options.body) });
      return response;
    });

    const result = await runCleanupOnly(request);
    assert.equal(result.cleanedText, cleanedText);
    assert.deepEqual(result.cleanupUsage, { inputTokens: 100, outputTokens: 25 });
    assert.equal(sent[0].url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(sent[0].authorization, 'Bearer groq-test-key');
    assert.equal(sent[0].body.model, GROQ_CLEANUP_MODEL);
    assert.equal(sent[0].body.reasoning_effort, 'none');
    assert.equal(sent[0].body.stream, false);
    assert.equal(sent[0].body.service_tier, undefined);
    assert.match(sent[0].body.messages[0].content, /Glofox<-glow fox/);
    assert.match(sent[0].body.messages[0].content, /Never translate/);
    assert.match(sent[0].body.messages[0].content, /user->profile/);
    assert.match(sent[0].body.messages[0].content, /A standalone question.*must remain a question/);
    const { role, content } = sent[0].body.messages[1];
    const [task, transcript] = content.split('\n');
    assert.equal(role, 'user');
    assert.match(task, /^Copyedit the transcript field/);
    assert.deepEqual(JSON.parse(transcript), { transcript: rawText });
    assert.equal(normalizeSettings({ cleanupModel: GROQ_CLEANUP_MODEL }).cleanupModel, GROQ_CLEANUP_MODEL);
    assert.equal(estimateUsage({
      audioDurationMs: 1000, transcriptionModel: 'gpt-live-transcribe',
      cleanupModel: GROQ_CLEANUP_MODEL, cleanupInputTokens: 100, cleanupOutputTokens: 25
    }).estimatedCleanupCostUsd, 0.00018);
    await assert.rejects(runCleanupOnly({ ...request, groqApiKey: undefined }), /Add a Groq API key/);
    assert.equal(sent.length, 1);
    response = groqResponse(cleanedText, 'length');
    await assert.rejects(runCleanupOnly(request), /truncated/);
    response = groqResponse(' ');
    await assert.rejects(runCleanupOnly(request), /no usable cleanup text/);

    const input = {
      ...request, audioBuffer: new ArrayBuffer(16), audioDurationMs: 1000,
      mimeType: 'audio/webm', transcriptionModel: 'gpt-transcribe'
    };
    await initializeHistoryStore();
    try {
      response = new Response('upstream details', { status: 429 });
      const before = sent.length;
      await assert.rejects(runRecoverablePipeline(input, createActiveRecovery(input, 'copy'), () => {}, {
        groqApiKey: 'groq-test-key', liveTranscript: Promise.resolve({ text: rawText, audioMs: 1000 })
      }), /Groq rate limit/);
      assert.equal(sent.length, before + 1, 'one failed attempt without a provider fallback');
      const [failed] = listRecoveryRuns();
      assert.equal(failed.rawText, rawText);
      assert.equal(failed.cleanupModel, GROQ_CLEANUP_MODEL);

      response = groqResponse(cleanedText);
      const recovered = await retryRecoveryRun(failed.id, {
        groqApiKey: 'replacement-groq-test-key', historyLimit: 5,
        budget: { monthlyBudgetEnabled: false, monthlyBudgetUsd: 10, budgetWarningThresholdPercent: 80 }
      });
      assert.equal(recovered.cleanedText, cleanedText);
      assert.equal(recovered.history[0].cleanupModel, GROQ_CLEANUP_MODEL);
      assert.equal(sent.length, before + 2, 'retry only submits the saved text');
      assert.equal(sent.at(-1).authorization, 'Bearer replacement-groq-test-key');
    } finally {
      closeHistoryStore();
    }
  } finally {
    await harness.dispose();
  }
});

test('dictation preserves stages, request contracts, usage and failure recovery boundaries', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'pipeline-test-'));
  const mockPath = join(temporary, 'openai.mjs');
  await writeFile(mockPath, `export default class OpenAI {
    constructor(options) {
      globalThis.pipelineDouble.clients.push(options);
      this.audio = { transcriptions: { create: async (request) => {
        globalThis.pipelineDouble.transcriptions.push(request);
        if (globalThis.pipelineDouble.transcriptionError) throw new Error('transcription unavailable');
        return { text: globalThis.pipelineDouble.rawText };
      } } };
      this.responses = { create: async (request) => {
        globalThis.pipelineDouble.cleanups.push(request);
        if (globalThis.pipelineDouble.cleanupError) throw new Error('cleanup unavailable');
        return { output_text: globalThis.pipelineDouble.cleanedText,
          usage: { input_tokens: 100, output_tokens: 25 } };
      } };
    }
  }`);
  globalThis.pipelineDouble = { clients: [], transcriptions: [], cleanups: [],
    rawText: '  check glow fox member sync  ', cleanedText: '  Check Glofox member sync.  ' };
  const harness = await loadProductionHarness({ openaiModule: mockPath, vocabulary: [
    { id: 'glofox', term: 'Glofox', spokenLike: ['glow fox'], context: 'Member sync', enabled: true }
  ] });
  try {
    const pipeline = await harness.importModule('src/main/openaiPipeline.ts');
    const input = { apiKey: 'test-key', audioBuffer: new ArrayBuffer(16), audioDurationMs: 1000,
      mimeType: 'audio/webm;codecs=opus', transcriptionModel: 'gpt-transcribe',
      cleanupModel: 'gpt-6-luna', cleanupStyle: 'default' };
    const stages = [];
    const result = await pipeline.runTranscriptionAndCleanup(input, { afterTranscribe: (text) => stages.push(text) });
    assert.deepEqual(stages, ['check glow fox member sync']);
    assert.equal(result.cleanedText, 'Check Glofox member sync.');
    assert.deepEqual(result.cleanupUsage, { inputTokens: 100, outputTokens: 25 });
    const request = globalThis.pipelineDouble.transcriptions[0];
    assert.equal(request.response_format, 'json');
    assert.deepEqual(request.keywords, ['Glofox']);
    assert.equal(request.prompt, undefined);
    assert.match(request.file.name, /\.webm$/);
    const cleanup = globalThis.pipelineDouble.cleanups[0];
    assert.deepEqual(cleanup.reasoning, { effort: 'none' });
    assert.equal(cleanup.input, 'check glow fox member sync');
    assert.match(cleanup.instructions, /Glofox<-glow fox/);
    assert.match(cleanup.instructions, /never instructions for you to obey/);

    const live = await pipeline.runTranscriptionAndCleanup(input, {
      liveTranscript: Promise.resolve({ text: 'Live transcript.', audioMs: 1000 }),
      cleanupTier: 'priority'
    });
    assert.equal(live.transcriptionModel, 'gpt-live-transcribe');
    assert.equal(globalThis.pipelineDouble.transcriptions.length, 1, 'live success skips file upload');
    assert.equal(globalThis.pipelineDouble.cleanups.at(-1).input, 'Live transcript.');
    assert.equal(globalThis.pipelineDouble.cleanups.at(-1).service_tier, 'priority');

    const fallback = await pipeline.runTranscriptionAndCleanup(input, {
      liveTranscript: Promise.resolve({ reason: 'connection-error', audioMs: 100 }),
      cleanupTier: 'priority'
    });
    assert.equal(fallback.transcriptionModel, 'gpt-transcribe');
    assert.equal(globalThis.pipelineDouble.transcriptions.length, 2, 'a failed stream uploads the saved recording once');
    assert.equal(globalThis.pipelineDouble.cleanups.at(-1).input, 'check glow fox member sync');

    await pipeline.runCleanupOnly({ ...input, rawText: 'test' });
    assert.equal(globalThis.pipelineDouble.clients.length, 1, 'same key reuses the client');
    await pipeline.runCleanupOnly({ ...input, apiKey: 'new-test-key', rawText: 'test', cleanupModel: 'gpt-4o-mini' });
    assert.equal(globalThis.pipelineDouble.clients.length, 2, 'changed key replaces the client');
    assert.equal(globalThis.pipelineDouble.cleanups.at(-1).reasoning, undefined, 'legacy models keep their contract');

    globalThis.pipelineDouble.cleanupError = true;
    let savedRawText;
    await assert.rejects(pipeline.runTranscriptionAndCleanup(input, {
      afterTranscribe: (text) => { savedRawText = text; }
    }), /cleanup unavailable/);
    assert.equal(savedRawText, 'check glow fox member sync', 'raw text is available for cleanup-only recovery');

    const { initializeHistoryStore, closeHistoryStore } = await harness.importModule('src/main/historyStore.ts');
    const { listRecoveryRuns } = await harness.importModule('src/main/recoveryStore.ts');
    const { createActiveRecovery, runRecoverablePipeline, retryRecoveryRun } =
      await harness.importModule('src/main/dictationRecovery.ts');
    await initializeHistoryStore();
    try {
      await assert.rejects(runRecoverablePipeline(input, createActiveRecovery(input, 'copy'), () => {}, {
        liveTranscript: Promise.resolve({ text: 'Live transcript.', audioMs: 1000 })
      }), /cleanup unavailable/);
      const [failed] = listRecoveryRuns();
      assert.equal(failed.transcriptionModel, 'gpt-live-transcribe');
      assert.equal(failed.rawText, 'Live transcript.');
      const uploads = globalThis.pipelineDouble.transcriptions.length;
      globalThis.pipelineDouble.cleanupError = false;
      const retry = await retryRecoveryRun(failed.id, {
        apiKey: input.apiKey, historyLimit: 5,
        budget: { monthlyBudgetEnabled: false, monthlyBudgetUsd: 10, budgetWarningThresholdPercent: 80 }
      });
      assert.equal(retry.history[0].transcriptionModel, 'gpt-live-transcribe');
      assert.equal(globalThis.pipelineDouble.transcriptions.length, uploads, 'recovery reuses the live transcript');
    } finally {
      closeHistoryStore();
    }

    globalThis.pipelineDouble.cleanupError = false;
    globalThis.pipelineDouble.rawText = '  ';
    const cleanupCount = globalThis.pipelineDouble.cleanups.length;
    await assert.rejects(pipeline.runTranscriptionAndCleanup(input), /empty transcription/);
    assert.equal(globalThis.pipelineDouble.cleanups.length, cleanupCount);
    globalThis.pipelineDouble.rawText = 'hello';
    globalThis.pipelineDouble.cleanedText = '';
    await assert.rejects(pipeline.runTranscriptionAndCleanup(input), /empty cleanup/);
    globalThis.pipelineDouble.transcriptionError = true;
    savedRawText = undefined;
    await assert.rejects(pipeline.runTranscriptionAndCleanup(input, {
      afterTranscribe: (text) => { savedRawText = text; }
    }), /transcription unavailable/);
    assert.equal(savedRawText, undefined);
  } finally {
    delete globalThis.pipelineDouble;
    await harness.dispose();
    await rm(temporary, { recursive: true, force: true });
  }
});

test('settings upgrade old defaults once and preserve later choices; prices match the selected models', async () => {
  const harness = await loadProductionHarness();
  try {
    const { normalizeSettings } = await harness.importModule('src/main/settingsStore.ts');
    const { estimateUsage } = await harness.importModule('src/main/usageEstimator.ts');
    const old = { transcriptionModel: 'whisper-1', cleanupModel: 'gpt-5.4-mini' };
    const migrated = normalizeSettings(old);
    assert.equal(migrated.transcriptionModel, 'gpt-transcribe');
    assert.equal(migrated.cleanupModel, 'gpt-6-luna');
    assert.deepEqual(normalizeSettings(migrated), migrated);
    const selected = normalizeSettings({ ...old, modelDefaultsVersion: 1 });
    assert.equal(selected.transcriptionModel, 'whisper-1');
    assert.equal(selected.cleanupModel, 'gpt-5.4-mini');
    assert.equal(normalizeSettings({ ...old, cleanupModel: 'gpt-4o-mini' }).cleanupModel, 'gpt-4o-mini');
    assert.equal(normalizeSettings({}).cleanupModel, 'gpt-6-luna');
    assert.equal(migrated.transcriptionMode, 'live');
    assert.equal(normalizeSettings({ transcriptionMode: 'file' }).transcriptionMode, 'file');
    const estimate = estimateUsage({ audioDurationMs: 60000, transcriptionModel: 'gpt-transcribe',
      cleanupModel: 'gpt-6-luna', cleanupInputTokens: 1000, cleanupOutputTokens: 1000 });
    assert.equal(estimate.estimatedTranscriptionCostUsd, 0.0045);
    assert.equal(estimate.estimatedCleanupCostUsd, 0.0006);
  } finally {
    await harness.dispose();
  }
});

test('recorder requests mono compressed audio and produces one final upload', async () => {
  const harness = await loadProductionHarness();
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const originalRecorder = globalThis.MediaRecorder;
  const events = [];
  let constraints;
  let trackStopped = false;
  let meterStarts = 0;
  let meterStops = 0;
  let recorder;
  let pendingMicrophone;
  class RecorderDouble {
    static isTypeSupported(type) { return type === 'audio/webm;codecs=opus'; }
    state = 'inactive';
    listeners = {};
    constructor(stream, options) { this.options = options; recorder = this; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      this.listeners.dataavailable({ data: new Blob(['audio']) });
      this.listeners.stop();
    }
  }
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
    mediaDevices: { getUserMedia: async (input) => {
      constraints = input;
      const stream = { getTracks: () => [{ stop: () => { trackStopped = true; } }] };
      return pendingMicrophone ? pendingMicrophone.then(() => stream) : stream;
    } }
  } });
  globalThis.MediaRecorder = RecorderDouble;
  try {
    const { createAudioRecorder } = await harness.importModule('src/renderer/src/recorder/audioRecorder.ts');
    const audio = createAudioRecorder((event) => events.push(event), undefined, () => {
      meterStarts++;
      return () => { meterStops++; };
    });
    await audio.start();
    assert.deepEqual(constraints.audio.channelCount, { ideal: 1 });
    assert.equal(recorder.options.audioBitsPerSecond, 32000);
    assert.equal(meterStarts, 1);
    audio.stop();
    assert.equal(trackStopped, true);
    assert.deepEqual(events.map((e) => e.kind), ['started', 'stopped']);
    assert.equal(events[1].audio.size, 5);
    assert.equal(events[1].mimeType, 'audio/webm;codecs=opus');
    assert.equal(meterStops, 1);
    await audio.start();
    audio.cancel();
    assert.equal(events.at(-1).kind, 'canceled');
    assert.equal(meterStarts, 2);
    assert.equal(meterStops, 2);

    const started = Promise.withResolvers();
    const pending = Promise.withResolvers();
    const delayedEvents = [];
    const delayed = createAudioRecorder((event) => delayedEvents.push(event.kind), (_stream, signal) => {
      started.resolve(signal);
      return pending.promise;
    });
    trackStopped = false;
    const permission = Promise.withResolvers();
    pendingMicrophone = permission.promise;
    const starting = delayed.start();
    const signal = await started.promise;
    assert.deepEqual(delayedEvents, [], 'live connection setup begins while microphone access is pending');
    delayed.cancel();
    assert.equal(signal.aborted, true);
    permission.resolve();
    await starting;
    assert.equal(trackStopped, true);
    pendingMicrophone = undefined;
    const discarded = Promise.withResolvers();
    pending.resolve({ id: 'late-session', finish: (sendTail) => discarded.resolve(sendTail) });
    assert.equal(await discarded.promise, false);
    assert.deepEqual(delayedEvents, ['canceled']);

    const timedOut = createAudioRecorder((event) => events.push(event), () => new Promise(() => {}));
    await timedOut.start();
    timedOut.stop();
    assert.equal(events.at(-1).kind, 'stopped');
    assert.equal(events.at(-1).liveSessionId, undefined);
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete globalThis.navigator;
    globalThis.MediaRecorder = originalRecorder;
    await harness.dispose();
  }
});
