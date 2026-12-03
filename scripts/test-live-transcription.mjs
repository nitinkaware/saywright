import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { loadProductionHarness } from './production-harness.mjs';

class TestSocket extends EventEmitter {
  readyState = 1;
  bufferedAmount = 0;
  sent = [];
  closed = 0;

  send(message) {
    this.sent.push(JSON.parse(message));
  }

  close() {
    this.closed++;
    this.readyState = 3;
    this.emit('close', 1000);
  }

  receive(type, details = {}) {
    this.emit('message', JSON.stringify({ type, ...details }));
  }
}

test('stream sends queued audio, commits once, and uses only the final text for that commit', async () => {
  const harness = await loadProductionHarness();
  try {
    const { LiveTranscription } = await harness.importModule('src/main/liveTranscription.ts');
    const socket = new TestSocket();
    const session = new LiveTranscription('test-key', ['member sync'], true, () => socket);
    session.append(new ArrayBuffer(4800));
    socket.emit('open');
    const input = socket.sent[0].session.audio.input;
    assert.equal(input.transcription.model, 'gpt-live-transcribe');
    assert.deepEqual(input.transcription.keywords, ['member sync']);
    assert.deepEqual(input.noise_reduction, { type: 'far_field' });
    assert.equal(input.turn_detection, null);
    socket.receive('session.updated');
    session.append(new ArrayBuffer(100));
    socket.receive('conversation.item.input_audio_transcription.delta', { delta: 'partial' });
    const result = session.finish();
    assert.equal(session.finish(), result);
    session.append(new ArrayBuffer(100));
    assert.deepEqual(socket.sent.slice(1).map(({ type }) => type), [
      'input_audio_buffer.append', 'input_audio_buffer.append', 'input_audio_buffer.commit'
    ]);
    socket.receive('input_audio_buffer.committed', { item_id: 'current' });
    socket.receive('conversation.item.input_audio_transcription.completed', { item_id: 'stale', transcript: 'wrong' });
    socket.receive('conversation.item.input_audio_transcription.completed', { item_id: 'current', transcript: 'Final.' });
    const transcript = await result;
    assert.equal(transcript.text, 'Final.');
    assert.equal(transcript.audioMs, 4900 / 48);
    assert.ok(Number.isFinite(transcript.firstDeltaAt));
    assert.equal(socket.closed, 1);
  } finally {
    await harness.dispose();
  }
});

test('cancellation never commits and a dropped connection makes file fallback available', async () => {
  const harness = await loadProductionHarness();
  try {
    const { LiveTranscription } = await harness.importModule('src/main/liveTranscription.ts');
    const canceledSocket = new TestSocket();
    const canceled = new LiveTranscription('test-key', undefined, false, () => canceledSocket);
    canceled.append(new ArrayBuffer(4800));
    canceled.discard();
    assert.deepEqual(await canceled.finish(), { reason: 'capture-canceled', audioMs: 0 });
    assert.equal(canceledSocket.sent.length, 0);

    const connectingSocket = new TestSocket();
    const connecting = new LiveTranscription('test-key', undefined, false, () => connectingSocket);
    connectingSocket.emit('open');
    connecting.append(new ArrayBuffer(4800));
    const stoppedWhileConnecting = connecting.finish();
    connectingSocket.receive('session.updated');
    assert.deepEqual(await stoppedWhileConnecting, { reason: 'session-not-ready-at-stop', audioMs: 0 });
    assert.equal(connectingSocket.closed, 1);
    assert.deepEqual(connectingSocket.sent.map(({ type }) => type), ['session.update']);

    const brokenSocket = new TestSocket();
    const broken = new LiveTranscription('test-key', undefined, false, () => brokenSocket);
    brokenSocket.emit('open');
    brokenSocket.receive('session.updated');
    broken.append(new ArrayBuffer(4800));
    brokenSocket.emit('close', 1006);
    assert.deepEqual(await broken.finish(), { reason: 'connection-closed-1006', audioMs: 100 });
    assert.equal(brokenSocket.sent.filter(({ type }) => type === 'input_audio_buffer.commit').length, 0);
  } finally {
    await harness.dispose();
  }
});

test('PCM capture sends the last partial chunk before acknowledging stop', async () => {
  let Processor;
  const sent = [];
  class AudioWorkletProcessor {
    port = { postMessage: (message) => sent.push(message) };
  }
  runInNewContext(await readFile(new URL('../src/renderer/src/recorder/pcmWorklet.js', import.meta.url), 'utf8'), {
    AudioWorkletProcessor,
    registerProcessor: (_name, processor) => { Processor = processor; }
  });
  const capture = new Processor();
  assert.equal(capture.process([[new Float32Array(2470).fill(0.5)]]), true);
  capture.port.onmessage();
  assert.equal(sent[0].byteLength, 4800);
  assert.equal(sent[1].byteLength, 140);
  assert.equal(new Int16Array(sent[1])[0], 16383);
  assert.equal(sent[2], 'finished');
  assert.equal(capture.process([[new Float32Array(128)]]), false);
});

test('the microphone meter sends only levels at 20 Hz and distinguishes speech energy from silence', async () => {
  let Processor;
  const levels = [];
  class AudioWorkletProcessor {
    port = { postMessage: (level) => levels.push(level) };
  }
  runInNewContext(await readFile(new URL('../src/renderer/src/recorder/micLevelWorklet.js', import.meta.url), 'utf8'), {
    AudioWorkletProcessor,
    sampleRate: 48000,
    registerProcessor: (_name, processor) => { Processor = processor; }
  });
  const meter = new Processor();
  meter.process([[new Float32Array(1200)]]);
  assert.equal(levels.length, 0);
  meter.process([[new Float32Array(1200)]]);
  meter.process([[new Float32Array(2400).fill(0.02)]]);
  meter.process([[new Float32Array(2400).fill(0.5)]]);
  meter.process([[new Float32Array(2400)]]);
  assert.equal(levels.length, 4);
  assert.equal(levels[0], 0);
  assert.ok(levels[1] > 0 && levels[1] < levels[2]);
  assert.equal(levels[2], 1);
  assert.equal(levels[3], 0);
});

test('the pill centers above the usable bottom edge of either display', async () => {
  const harness = await loadProductionHarness();
  try {
    const { overlayFrame } = await harness.importModule('src/main/windows/overlayFrame.ts');
    assert.deepEqual(overlayFrame({ x: 0, y: 28, width: 1280, height: 740 }),
      { x: 538, y: 688, width: 204, height: 68 });
    assert.deepEqual(overlayFrame({ x: -1920, y: -160, width: 1920, height: 1040 }),
      { x: -1062, y: 800, width: 204, height: 68 });
  } finally {
    await harness.dispose();
  }
});

test('live IPC requires the capture ID and abandons sessions on renderer reload', async () => {
  const handlers = new Map();
  const sessions = [];
  globalThis.dictationTestIpc = {
    handle: (name, handler) => handlers.set(name, handler),
    on: (name, handler) => handlers.set(name, handler)
  };
  const harness = await loadProductionHarness();
  try {
    const { registerLiveDictation } = await harness.importModule('src/main/liveDictationIpc.ts');
    const sender = Object.assign(new EventEmitter(), { isDestroyed: () => false });
    const state = { mainWindow: { webContents: sender }, settings: { apiKey: 'test-key' } };
    const live = registerLiveDictation(state, () => false, () => {
      const session = {
        discarded: false,
        discard() { this.discarded = true; },
        finish: async () => ({ text: 'Current recording.', audioMs: 1000 })
      };
      sessions.push(session);
      return session;
    });
    const first = await handlers.get('dictation:live-begin')({ sender });
    assert.equal(live.finish(sender, undefined), undefined, 'file submissions cannot consume an old stream');
    assert.equal(live.finish(sender, 'wrong-id'), undefined);
    sender.emit('did-start-loading');
    assert.equal(sessions[0].discarded, true);
    assert.equal(live.finish(sender, first), undefined);

    const second = await handlers.get('dictation:live-begin')({ sender });
    assert.equal(live.finish(sender, first), undefined);
    assert.equal((await live.finish(sender, second)).text, 'Current recording.');
    assert.equal(live.finish(sender, second), undefined, 'a matching session is consumed once');
  } finally {
    delete globalThis.dictationTestIpc;
    await harness.dispose();
  }
});
