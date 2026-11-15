import OpenAI from 'openai';
import { toFile } from 'openai/uploads';
import { buildCleanupInstructions } from './cleanupPrompt';
import type { CleanupStyle, DictationRunInput } from '../shared/dictation';
import { extensionFromMimeType } from './media';
import { loadVocabulary } from './vocabularyStore';
import { logTiming } from './timing';
import { buildTranscriptionHints } from './transcriptionVocabulary';
import type { LiveTranscript } from './liveTranscription';
import { LIVE_TRANSCRIPTION_MODEL } from '../shared/modelRegistry';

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
  const cleanupResult = await cleanup(
    client, input.cleanupModel, input.cleanupStyle, rawText, vocabulary, options?.cleanupTier
  );
  return {
    rawText,
    cleanedText: cleanupResult.cleanedText,
    cleanupUsage: cleanupResult.usage,
    transcriptionModel
  };
}

export async function runCleanupOnly(input: {
  apiKey?: string;
  cleanupModel: string;
  cleanupStyle: CleanupStyle;
  rawText: string;
}): Promise<{ cleanedText: string; cleanupUsage: CleanupUsage }> {
  const client = getClient(input.apiKey);
  const cleanupResult = await cleanup(
    client, input.cleanupModel, input.cleanupStyle, input.rawText, await loadVocabulary()
  );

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
  client: OpenAI,
  cleanupModel: string,
  cleanupStyle: CleanupStyle,
  rawText: string,
  vocabulary: Awaited<ReturnType<typeof loadVocabulary>>,
  serviceTier?: DictationPipelineOptions['cleanupTier']
): Promise<{ cleanedText: string; usage: CleanupUsage }> {
  if (shouldSimulateCleanupFailure()) {
    throw new Error('Dev simulation: cleanup failed after transcription succeeded.');
  }

  const cleanupStartedAt = Date.now();
  const response = await client.responses.create({
    model: cleanupModel,
    ...(serviceTier && { service_tier: serviceTier }),
    ...(cleanupModel === 'gpt-6-luna' ? { reasoning: { effort: 'none' as const } } : {}),
    instructions: buildCleanupInstructions({
      rawText,
      cleanupStyle,
      vocabulary
    }),
    input: rawText
  });
  logTiming('cleanup request', cleanupStartedAt);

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
