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

export function buildVocabularyGeneratorPrompt(): string {
  return `Create a Saywright custom vocabulary JSON file from the context I provide.

Return only valid JSON. Do not wrap it in Markdown, prose, comments, or code fences.

Output format:
[
  {
    "id": "stable-kebab-case-id",
    "term": "Canonical spelling, casing, acronym, name, title, or phrase",
    "spokenLike": ["common mishearing", "phonetic variant", "spoken expansion"],
    "context": "Short clue for when this term is relevant.",
    "enabled": true,
    "createdAt": "2026-06-18T00:00:00.000Z",
    "updatedAt": "2026-06-18T00:00:00.000Z"
  }
]

Rules:
- Include terms that speech-to-text may misunderstand: uncommon names, brands, places, acronyms, domain terms, product names, APIs, medicines, restaurants, book titles, workflows, or phrases with unusual spelling.
- Use the exact preferred spelling and casing in "term".
- Put likely misheard forms in "spokenLike"; include phonetic forms, expansions, and common wrong transcript versions.
- Keep "context" compact but useful. Mention nearby words or situations that help Saywright know when to use the term.
- Prefer specific terms over generic words. Do not add common words unless the user clearly uses them as a named thing.
- Do not include passwords, API keys, tokens, private credentials, or secrets.
- Do not include duplicates. If two entries overlap, keep the clearest canonical term.
- Use "enabled": true for each entry unless I explicitly say a term should be disabled.
- Generate stable lowercase kebab-case ids. Example: "worcestershire-sauce" or "glofox".
- Use the same ISO timestamp for createdAt and updatedAt in every generated entry.
- If there is not enough context to create useful entries, return an empty JSON array: [].

Quality bar:
- The file should be ready to import into Saywright without editing.
- The vocabulary should help recognition and cleanup preserve terms without forcing them into unrelated speech.
- The context should be short enough for prompts but clear enough to disambiguate the term.

Now analyze the following user context and produce the JSON array.`;
}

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

function normalizeVocabularyEntry(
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
