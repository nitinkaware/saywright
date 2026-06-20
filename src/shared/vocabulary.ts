export interface VocabularyEntry {
  id: string;
  term: string;
  spokenLike: string[];
  context: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export type VocabularyInput = Partial<VocabularyEntry>;

export const MAX_VOCABULARY_HINTS = 40;
export const MAX_VOCABULARY_HINT_CHARS = 1800;

export function normalizeVocabularyEntries(candidate: unknown): VocabularyEntry[] {
  const source = Array.isArray(candidate)
    ? candidate
    : isRecord(candidate) && Array.isArray(candidate.entries)
      ? candidate.entries
      : [];
  const now = new Date().toISOString();
  const seenIds = new Set<string>();

  return source
    .filter(isRecord)
    .map((entry) => normalizeVocabularyEntry(entry, now, seenIds))
    .filter((entry): entry is VocabularyEntry => entry !== null);
}

export function normalizeVocabularyEntry(
  candidate: VocabularyInput,
  now = new Date().toISOString(),
  seenIds = new Set<string>()
): VocabularyEntry | null {
  const term = readString(candidate.term);

  if (!term) {
    return null;
  }

  const id = uniqueId(readString(candidate.id), seenIds);
  const createdAt = readString(candidate.createdAt) || now;

  return {
    id,
    term,
    spokenLike: readStringList(candidate.spokenLike),
    context: readString(candidate.context),
    enabled: candidate.enabled !== false,
    createdAt,
    updatedAt: readString(candidate.updatedAt) || now
  };
}

export function createVocabularyEntry(input?: VocabularyInput): VocabularyEntry {
  const now = new Date().toISOString();

  return {
    id: createId(),
    term: readString(input?.term),
    spokenLike: readStringList(input?.spokenLike),
    context: readString(input?.context),
    enabled: input?.enabled !== false,
    createdAt: now,
    updatedAt: now
  };
}

export function parseSpokenLikeInput(value: string): string[] {
  return readStringList(value.split(','));
}

export function formatSpokenLikeInput(values: string[]): string {
  return values.join(', ');
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();

  return value
    .map(readString)
    .filter(Boolean)
    .filter((item) => {
      const key = item.toLowerCase();

      if (seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });
}

function uniqueId(candidate: string, seenIds: Set<string>): string {
  let id = candidate || createId();

  while (seenIds.has(id)) {
    id = createId();
  }

  seenIds.add(id);
  return id;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }

  return `vocab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
