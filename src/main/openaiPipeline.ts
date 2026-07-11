import OpenAI from 'openai';
import { toFile } from 'openai/uploads';
import { buildCleanupInstructions } from './cleanupPrompt';
import type { CleanupStyle, DictationRunInput } from '../shared/dictation';
import { extensionFromMimeType } from './media';
import { loadVocabulary } from './vocabularyStore';

export interface DictationPipelineResult {
  rawText: string;
  cleanedText: string;
  cleanupUsage: CleanupUsage;
}

export interface CleanupUsage {
  inputTokens: number;
  outputTokens: number;
}

function resolveApiKey(apiKey?: string): string {
  const resolved = apiKey?.trim() || process.env.OPENAI_API_KEY;

  if (!resolved) {
    throw new Error('OpenAI API key is required. Enter it in the prototype settings or set OPENAI_API_KEY.');
  }

  return resolved;
}

export async function runTranscriptionAndCleanup(
  input: DictationRunInput,
  hooks?: { afterTranscribe?: (rawText: string) => void }
): Promise<DictationPipelineResult> {
  const client = new OpenAI({ apiKey: resolveApiKey(input.apiKey) });
  const rawText = await transcribe(client, input);
  hooks?.afterTranscribe?.(rawText);
  const cleanupResult = await cleanup(client, input.cleanupModel, input.cleanupStyle, rawText);
  return {
    rawText,
    cleanedText: cleanupResult.cleanedText,
    cleanupUsage: cleanupResult.usage
  };
}

export async function runCleanupOnly(input: {
  apiKey?: string;
  cleanupModel: string;
  cleanupStyle: CleanupStyle;
  rawText: string;
}): Promise<{ cleanedText: string; cleanupUsage: CleanupUsage }> {
  const client = new OpenAI({ apiKey: resolveApiKey(input.apiKey) });
  const cleanupResult = await cleanup(client, input.cleanupModel, input.cleanupStyle, input.rawText);

  return {
    cleanedText: cleanupResult.cleanedText,
    cleanupUsage: cleanupResult.usage
  };
}

async function transcribe(client: OpenAI, input: DictationRunInput): Promise<string> {
  const extension = extensionFromMimeType(input.mimeType);
  const audioFile = await toFile(
    new Uint8Array(input.audioBuffer),
    `saywright-recording-${Date.now()}.${extension}`,
    { type: input.mimeType || 'audio/webm' }
  );

  const transcription = await client.audio.transcriptions.create({
    file: audioFile,
    model: input.transcriptionModel,
    response_format: 'text'
  });

  const rawText = String(transcription).trim();

  if (!rawText) {
    throw new Error('OpenAI returned an empty transcription.');
  }

  return rawText;
}

async function cleanup(
  client: OpenAI,
  cleanupModel: string,
  cleanupStyle: CleanupStyle,
  rawText: string
): Promise<{ cleanedText: string; usage: CleanupUsage }> {
  if (shouldSimulateCleanupFailure()) {
    throw new Error('Dev simulation: cleanup failed after transcription succeeded.');
  }

  const response = await client.responses.create({
    model: cleanupModel,
    instructions: buildCleanupInstructions({
      rawText,
      cleanupStyle,
      vocabulary: await loadVocabulary()
    }),
    input: rawText
  });

  const cleanedText = response.output_text?.trim();

  if (!cleanedText) {
    throw new Error('OpenAI returned an empty cleanup response.');
  }

  return {
    cleanedText,
    usage: readCleanupUsage(response.usage)
  };
}

function shouldSimulateCleanupFailure(): boolean {
  return process.env.SAYWRIGHT_SIMULATE_CLEANUP_FAILURE === '1';
}

function readCleanupUsage(usage: unknown): CleanupUsage {
  const record = usage as Record<string, unknown> | undefined;

  return {
    inputTokens: readTokenCount(record?.input_tokens),
    outputTokens: readTokenCount(record?.output_tokens)
  };
}

function readTokenCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}
