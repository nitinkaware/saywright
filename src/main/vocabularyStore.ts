import { app } from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  createVocabularyEntry,
  normalizeVocabularyEntries,
  type VocabularyEntry,
  type VocabularyInput
} from '../shared/vocabulary';

const VOCABULARY_FILE = 'vocabulary.json';

export async function loadVocabulary(): Promise<VocabularyEntry[]> {
  try {
    const raw = await readFile(vocabularyPath(), 'utf8');
    return normalizeVocabularyEntries(JSON.parse(raw));
  } catch {
    return [];
  }
}

export async function saveVocabulary(entries: VocabularyEntry[]): Promise<VocabularyEntry[]> {
  const normalized = normalizeVocabularyEntries(entries);
  const path = vocabularyPath();

  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');

  return normalized;
}

export async function addVocabularyEntry(input?: VocabularyInput): Promise<VocabularyEntry[]> {
  const entries = await loadVocabulary();
  return saveVocabulary([...entries, createVocabularyEntry(input)]);
}

export async function updateVocabularyEntry(
  id: string,
  input: VocabularyInput
): Promise<VocabularyEntry[]> {
  const now = new Date().toISOString();
  const entries = await loadVocabulary();
  const nextEntries = entries.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          ...input,
          id: entry.id,
          createdAt: entry.createdAt,
          updatedAt: now
        }
      : entry
  );

  return saveVocabulary(nextEntries);
}

export async function deleteVocabularyEntry(id: string): Promise<VocabularyEntry[]> {
  const entries = await loadVocabulary();
  return saveVocabulary(entries.filter((entry) => entry.id !== id));
}

export async function importVocabularyJson(rawJson: string): Promise<VocabularyEntry[]> {
  let parsed: unknown;

  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Vocabulary import must be valid JSON.');
  }

  return saveVocabulary(normalizeVocabularyEntries(parsed));
}

export async function exportVocabularyJson(): Promise<string> {
  const entries = await loadVocabulary();
  return `${JSON.stringify(entries, null, 2)}\n`;
}

function vocabularyPath(): string {
  return join(app.getPath('userData'), VOCABULARY_FILE);
}
