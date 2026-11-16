export type SupportedModelKind = 'transcription' | 'cleanup';

export interface BaseSupportedModel {
  id: string;
  label: string;
  kind: SupportedModelKind;
}

export interface TranscriptionModelPricing {
  unit: 'minute';
  usdPerMinute: number;
}

export interface CleanupModelPricing {
  unit: 'millionTokens';
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
}

export interface TranscriptionModel extends BaseSupportedModel {
  kind: 'transcription';
  pricing: TranscriptionModelPricing;
}

export interface CleanupModel extends BaseSupportedModel {
  kind: 'cleanup';
  pricing: CleanupModelPricing;
}

export type SupportedModel = TranscriptionModel | CleanupModel;

export const SUPPORTED_TRANSCRIPTION_MODELS: TranscriptionModel[] = [
  {
    id: 'gpt-transcribe',
    label: 'GPT-Transcribe (recommended)',
    kind: 'transcription',
    pricing: { unit: 'minute', usdPerMinute: 0.0045 }
  },
  {
    id: 'whisper-1',
    label: 'Whisper',
    kind: 'transcription',
    pricing: { unit: 'minute', usdPerMinute: 0.006 }
  },
  {
    id: 'gpt-4o-mini-transcribe',
    label: 'GPT-4o mini Transcribe',
    kind: 'transcription',
    pricing: { unit: 'minute', usdPerMinute: 0.003 }
  },
  {
    id: 'gpt-4o-transcribe',
    label: 'GPT-4o Transcribe',
    kind: 'transcription',
    pricing: { unit: 'minute', usdPerMinute: 0.006 }
  }
];

export const GROQ_CLEANUP_MODEL = 'qwen/qwen3.8-27b';

export const SUPPORTED_CLEANUP_MODELS: CleanupModel[] = [
  {
    id: 'gpt-6-luna',
    label: 'GPT-6 Luna (recommended)',
    kind: 'cleanup',
    pricing: {
      unit: 'millionTokens',
      inputUsdPerMillion: 0.1,
      outputUsdPerMillion: 0.5
    }
  },
  {
    id: 'gpt-5.4-mini',
    label: 'GPT-5.4 mini',
    kind: 'cleanup',
    pricing: {
      unit: 'millionTokens',
      inputUsdPerMillion: 0.75,
      outputUsdPerMillion: 4.5
    }
  },
  {
    id: 'gpt-5.4',
    label: 'GPT-5.4',
    kind: 'cleanup',
    pricing: {
      unit: 'millionTokens',
      inputUsdPerMillion: 2.5,
      outputUsdPerMillion: 15
    }
  },
  {
    id: 'gpt-4o-mini',
    label: 'GPT-4o mini',
    kind: 'cleanup',
    pricing: {
      unit: 'millionTokens',
      inputUsdPerMillion: 0.15,
      outputUsdPerMillion: 0.6
    }
  },
  {
    id: GROQ_CLEANUP_MODEL,
    label: 'Qwen 3.8 27B (Groq)',
    kind: 'cleanup',
    pricing: { unit: 'millionTokens', inputUsdPerMillion: 0.8, outputUsdPerMillion: 4 }
  }
];

export const DEFAULT_TRANSCRIPTION_MODEL = 'gpt-transcribe';
export const LIVE_TRANSCRIPTION_MODEL = 'gpt-live-transcribe';
export const LIVE_TRANSCRIPTION_USD_PER_MINUTE = 0.017;
export const DEFAULT_CLEANUP_MODEL = 'gpt-6-luna';

export function isSupportedTranscriptionModel(model: string): boolean {
  return SUPPORTED_TRANSCRIPTION_MODELS.some((candidate) => candidate.id === model);
}

export function isSupportedCleanupModel(model: string): boolean {
  return SUPPORTED_CLEANUP_MODELS.some((candidate) => candidate.id === model);
}

export function getTranscriptionModel(model: string): TranscriptionModel | undefined {
  return SUPPORTED_TRANSCRIPTION_MODELS.find((candidate) => candidate.id === model);
}

export function getCleanupModel(model: string): CleanupModel | undefined {
  return SUPPORTED_CLEANUP_MODELS.find((candidate) => candidate.id === model);
}
