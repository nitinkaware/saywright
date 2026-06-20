import { app } from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  normalizeVocabularyEntries,
  type VocabularyEntry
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
