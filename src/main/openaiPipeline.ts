import OpenAI from 'openai';
import { toFile } from 'openai/uploads';
import { buildCleanupInstructions } from './cleanupPrompt';
import type { CleanupStyle, DictationRunInput } from '../shared/dictation';
import { extensionFromMimeType } from './media';
import { loadVocabulary } from './vocabularyStore';
import { logTiming } from './timing';
import { buildTranscriptionHints } from './transcriptionVocabulary';
import type { LiveTranscript } from './liveTranscription';
import { GROQ_CLEANUP_MODEL, LIVE_TRANSCRIPTION_MODEL } from '../shared/modelRegistry';
import { runGroqCleanup } from './groqCleanup';

// Keep one client for the current key; a settings change replaces it immediately.
let cachedClient: { apiKey: string; client: OpenAI } | undefined;

function getClient(apiKey?: string): OpenAI {
  const resolved = resolveApiKey(apiKey);
  if (cachedClient?.apiKey !== resolved) {
    cachedClient = { apiKey: resolved, client: new OpenAI({ apiKey: resolved }) };
  }
  return cachedClient.client;
}

export interface DictationPipelineResult {
  rawText: string;
  cleanedText: string;
  cleanupUsage: CleanupUsage;
  transcriptionModel: string;
}

export interface CleanupUsage {
  inputTokens: number;
  outputTokens: number;
  serviceTier?: string;
}

export interface TranscriptionSource {
  model: string;
  live?: LiveTranscript;
}

export interface DictationPipelineOptions {
  afterTranscribe?: (rawText: string, source: TranscriptionSource) => void;
  liveTranscript?: Promise<LiveTranscript>;
  cleanupTier?: 'default' | 'priority';
  groqApiKey?: string;
}

interface CleanupInput {
  apiKey?: string;
  groqApiKey?: string;
  cleanupModel: string;
  cleanupStyle: CleanupStyle;
  rawText: string;
  cleanupTier?: DictationPipelineOptions['cleanupTier'];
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
  options?: DictationPipelineOptions
): Promise<DictationPipelineResult> {
  const client = getClient(input.apiKey);
  const vocabulary = await loadVocabulary();
  const transcriptionStartedAt = Date.now();
  const live = await options?.liveTranscript;
  const streamed = live && 'text' in live ? live.text : undefined;
  const rawText = streamed ?? await transcribe(client, input, vocabulary);
  const transcriptionModel = streamed ? LIVE_TRANSCRIPTION_MODEL : input.transcriptionModel;
  logTiming('transcription request', transcriptionStartedAt);
  options?.afterTranscribe?.(rawText, { model: transcriptionModel, live });
  const cleanupResult = await cleanup({
    apiKey: input.apiKey,
    groqApiKey: options?.groqApiKey,
    cleanupModel: input.cleanupModel,
    cleanupStyle: input.cleanupStyle,
    rawText,
    cleanupTier: options?.cleanupTier
  }, vocabulary);
  return {
    rawText,
    cleanedText: cleanupResult.cleanedText,
    cleanupUsage: cleanupResult.usage,
    transcriptionModel
  };
}

export async function runCleanupOnly(input: CleanupInput): Promise<{
  cleanedText: string;
  cleanupUsage: CleanupUsage;
}> {
  const cleanupResult = await cleanup(input, await loadVocabulary());

  return {
    cleanedText: cleanupResult.cleanedText,
    cleanupUsage: cleanupResult.usage
  };
}

async function transcribe(
  client: OpenAI,
  input: DictationRunInput,
  vocabulary: Awaited<ReturnType<typeof loadVocabulary>>
): Promise<string> {
  const extension = extensionFromMimeType(input.mimeType);
  const audioFile = await toFile(
    new Uint8Array(input.audioBuffer),
    `saywright-recording-${Date.now()}.${extension}`,
    { type: input.mimeType || 'audio/webm' }
  );

  const request = {
    file: audioFile,
    model: input.transcriptionModel,
    response_format: 'json' as const,
    ...buildTranscriptionHints(input.transcriptionModel, vocabulary)
  };
  // The installed SDK predates keyword hints; its body override preserves multipart upload.
  const transcription = await client.audio.transcriptions.create(request, { body: request });

  const rawText = transcription.text?.trim();

  if (!rawText) {
    throw new Error('OpenAI returned an empty transcription.');
  }

  return rawText;
}

async function cleanup(
  input: CleanupInput,
  vocabulary: Awaited<ReturnType<typeof loadVocabulary>>
): Promise<{ cleanedText: string; usage: CleanupUsage }> {
  if (shouldSimulateCleanupFailure()) {
    throw new Error('Dev simulation: cleanup failed after transcription succeeded.');
  }

  const cleanupStartedAt = Date.now();
  const { rawText, cleanupModel, cleanupStyle, cleanupTier } = input;
  const instructions = buildCleanupInstructions({ rawText, cleanupStyle, vocabulary });
  const result = cleanupModel === GROQ_CLEANUP_MODEL
    ? await runGroqCleanup({ apiKey: input.groqApiKey, instructions, rawText })
    : await cleanupWithOpenAI(getClient(input.apiKey), cleanupModel, instructions, rawText, cleanupTier);
  logTiming('cleanup request', cleanupStartedAt);
  return result;
}

async function cleanupWithOpenAI(
  client: OpenAI,
  cleanupModel: string,
  instructions: string,
  rawText: string,
  serviceTier?: DictationPipelineOptions['cleanupTier']
): Promise<{ cleanedText: string; usage: CleanupUsage }> {
  const response = await client.responses.create({
    model: cleanupModel,
    ...(serviceTier && { service_tier: serviceTier }),
    ...(cleanupModel === 'gpt-6-luna' ? { reasoning: { effort: 'none' as const } } : {}),
    instructions,
    input: rawText
  });

  const cleanedText = response.output_text?.trim();

  if (!cleanedText) {
    throw new Error('OpenAI returned an empty cleanup response.');
  }

  return {
    cleanedText,
    usage: {
      ...readCleanupUsage(response.usage),
      ...(response.service_tier && { serviceTier: response.service_tier })
    }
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
