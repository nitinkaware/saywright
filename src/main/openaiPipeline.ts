import OpenAI from 'openai';
import { toFile } from 'openai/uploads';
import { DEFAULT_CLEANUP_PROMPT } from './cleanupPrompt';

export interface DictationPipelineInput {
  apiKey?: string;
  audioBuffer: ArrayBuffer;
  mimeType: string;
  transcriptionModel: string;
  cleanupModel: string;
}

export interface DictationPipelineResult {
  rawText: string;
  cleanedText: string;
}

export interface TranscriptionInput {
  apiKey?: string;
  audioBuffer: ArrayBuffer;
  mimeType: string;
  transcriptionModel: string;
}

export interface CleanupInput {
  apiKey?: string;
  rawText: string;
  cleanupModel: string;
}

function resolveApiKey(apiKey?: string): string {
  const resolved = apiKey?.trim() || process.env.OPENAI_API_KEY;

  if (!resolved) {
    throw new Error('OpenAI API key is required. Enter it in the prototype settings or set OPENAI_API_KEY.');
  }

  return resolved;
}

export async function runTranscription(input: TranscriptionInput): Promise<{ rawText: string }> {
  const client = new OpenAI({ apiKey: resolveApiKey(input.apiKey) });
  const extension = extensionFromMimeType(input.mimeType);
  const audioFile = await toFile(
    new Uint8Array(input.audioBuffer),
    `wisper-recording-${Date.now()}.${extension}`,
    { type: input.mimeType || 'audio/webm' }
  );

  const transcription = await client.audio.transcriptions.create({
    file: audioFile,
    model: input.transcriptionModel,
    response_format: 'text'
  });

  const rawText = normalizeTranscription(transcription);

  if (!rawText.trim()) {
    throw new Error('OpenAI returned an empty transcription.');
  }

  return { rawText };
}

export async function runCleanup(input: CleanupInput): Promise<{ cleanedText: string }> {
  const client = new OpenAI({ apiKey: resolveApiKey(input.apiKey) });
  const cleanup = await client.responses.create({
    model: input.cleanupModel,
    instructions: DEFAULT_CLEANUP_PROMPT,
    input: input.rawText
  });

  const cleanedText = cleanup.output_text?.trim();

  if (!cleanedText) {
    throw new Error('OpenAI returned an empty cleanup response.');
  }

  return { cleanedText };
}

export async function runDictationPipeline(input: DictationPipelineInput): Promise<DictationPipelineResult> {
  const { rawText } = await runTranscription(input);
  const { cleanedText } = await runCleanup({
    apiKey: input.apiKey,
    rawText,
    cleanupModel: input.cleanupModel
  });

  return { rawText, cleanedText };
}

function normalizeTranscription(transcription: unknown): string {
  if (typeof transcription === 'string') {
    return transcription.trim();
  }

  if (
    transcription &&
    typeof transcription === 'object' &&
    'text' in transcription &&
    typeof transcription.text === 'string'
  ) {
    return transcription.text.trim();
  }

  return String(transcription ?? '').trim();
}

function extensionFromMimeType(mimeType: string): string {
  if (mimeType.includes('mp4')) {
    return 'mp4';
  }

  if (mimeType.includes('mpeg')) {
    return 'mp3';
  }

  if (mimeType.includes('wav')) {
    return 'wav';
  }

  return 'webm';
}
