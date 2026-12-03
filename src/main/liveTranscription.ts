import WebSocket from 'ws';
import { LIVE_TRANSCRIPTION_MODEL } from '../shared/modelRegistry';
const MAX_BUFFER_BYTES = 240_000; // Five seconds of 24 kHz mono PCM16.
const MIN_AUDIO_BYTES = 4_800; // A commit requires at least 100 ms.

export type LiveTranscript =
  | { text: string; audioMs: number; firstDeltaAt?: number }
  | { reason: string; audioMs: number };

export class LiveTranscription {
  private readonly socket: WebSocket;
  private readonly result: Promise<LiveTranscript>;
  private resolve!: (result: LiveTranscript) => void;
  private timer: ReturnType<typeof setTimeout>;
  private pending: ArrayBuffer[] = [];
  private pendingBytes = 0;
  private sentBytes = 0;
  private ready = false;
  private finishing = false;
  private settled = false;
  private committedItem?: string;
  private firstDeltaAt?: number;

  constructor(
    apiKey: string, keywords: string[] | undefined, noiseReduction: boolean,
    connect = (key: string) => new WebSocket('wss://api.openai.com/v1/realtime?intent=transcription', {
      headers: { Authorization: `Bearer ${key}` }
    })
  ) {
    this.result = new Promise((resolve) => { this.resolve = resolve; });
    this.socket = connect(apiKey);
    this.timer = setTimeout(() => this.fail('session-timeout'), 5000);
    this.socket.on('open', () => this.send({
      type: 'session.update',
      session: {
        type: 'transcription',
        audio: {
          input: {
            format: { type: 'audio/pcm', rate: 24000 },
            noise_reduction: noiseReduction ? { type: 'far_field' } : null,
            transcription: { model: LIVE_TRANSCRIPTION_MODEL, ...(keywords && { keywords }) },
            turn_detection: null
          }
        }
      }
    }));
    this.socket.on('message', (data) => this.receive(data.toString()));
    this.socket.on('error', () => this.fail('connection-error'));
    this.socket.on('unexpected-response', (_request, response) => {
      response.resume();
      this.fail(`http-${response.statusCode}`);
    });
    this.socket.on('close', (code) => this.fail(`connection-closed-${code}`));
  }

  append(chunk: ArrayBuffer): void {
    if (this.finishing || this.settled || chunk.byteLength === 0) return;
    if (chunk.byteLength % 2 !== 0 || this.pendingBytes + chunk.byteLength > MAX_BUFFER_BYTES) {
      this.fail('invalid-or-excess-audio');
    } else if (this.ready) {
      this.sendChunk(chunk);
    } else {
      this.pending.push(chunk);
      this.pendingBytes += chunk.byteLength;
    }
  }

  finish(): Promise<LiveTranscript> {
    if (this.finishing || this.settled) return this.result;
    if (!this.ready) {
      this.fail('session-not-ready-at-stop');
      return this.result;
    }
    this.finishing = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.fail('final-transcript-timeout'), 3000);
    this.commit();
    return this.result;
  }

  discard(): void {
    this.fail('capture-canceled');
  }

  private receive(message: string): void {
    if (this.settled) return;
    let event: Record<string, unknown>;
    try {
      event = JSON.parse(message);
    } catch {
      this.fail('invalid-server-message');
      return;
    }
    switch (event?.type) {
      case 'session.updated':
      case 'transcription_session.updated':
        if (this.ready) break;
        this.ready = true;
        clearTimeout(this.timer);
        for (const chunk of this.pending) this.sendChunk(chunk);
        this.pending = [];
        this.pendingBytes = 0;
        break;
      case 'input_audio_buffer.committed':
        if (this.finishing && typeof event.item_id === 'string') this.committedItem = event.item_id;
        break;
      case 'conversation.item.input_audio_transcription.delta':
        this.firstDeltaAt ??= performance.now();
        break;
      case 'conversation.item.input_audio_transcription.completed': {
        if (!this.committedItem || event.item_id !== this.committedItem) break;
        const text = typeof event.transcript === 'string' ? event.transcript.trim() : '';
        if (text) this.settle({ text, audioMs: this.sentBytes / 48, firstDeltaAt: this.firstDeltaAt });
        else this.fail('empty-transcript');
        break;
      }
      case 'error':
      case 'conversation.item.input_audio_transcription.failed': {
        const code = (event.error as { code?: unknown } | undefined)?.code;
        this.fail(typeof code === 'string' && /^[a-z0-9_.-]{1,80}$/i.test(code) ? code : 'server-error');
        break;
      }
    }
  }

  private sendChunk(chunk: ArrayBuffer): void {
    if (this.send({ type: 'input_audio_buffer.append', audio: Buffer.from(chunk).toString('base64') })) {
      this.sentBytes += chunk.byteLength;
    }
  }

  private commit(): void {
    if (this.sentBytes < MIN_AUDIO_BYTES) this.fail('short-audio');
    else this.send({ type: 'input_audio_buffer.commit' });
  }

  private send(event: object): boolean {
    if (this.settled) return false;
    if (this.socket.readyState !== WebSocket.OPEN || this.socket.bufferedAmount > MAX_BUFFER_BYTES) {
      this.fail('connection-backpressure');
      return false;
    }
    this.socket.send(JSON.stringify(event), (error) => {
      if (error) this.fail('send-error');
    });
    return true;
  }

  private fail(reason: string): void {
    this.settle({ reason, audioMs: this.sentBytes / 48 });
  }

  private settle(result: LiveTranscript): void {
    if (this.settled) return;
    this.settled = true;
    clearTimeout(this.timer);
    this.pending = [];
    this.resolve(result);
    this.socket.close();
  }
}
