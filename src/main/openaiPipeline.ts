import OpenAI from 'openai';
import { toFile } from 'openai/uploads';
import { DEFAULT_CLEANUP_PROMPT } from '../shared/settings';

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

export async function runDictationPipeline(input: DictationPipelineInput): Promise<DictationPipelineResult> {
  const apiKey = input.apiKey?.trim() || process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error('OpenAI API key is required. Enter it in the prototype settings or set OPENAI_API_KEY.');
  }

  const client = new OpenAI({ apiKey });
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

  const cleanup = await client.responses.create({
    model: input.cleanupModel,
    instructions: DEFAULT_CLEANUP_PROMPT,
    input: rawText
  });

  const cleanedText = cleanup.output_text?.trim();

  if (!cleanedText) {
    throw new Error('OpenAI returned an empty cleanup response.');
  }

  return {
    rawText,
    cleanedText
  };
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
