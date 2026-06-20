import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import OpenAI from 'openai';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const fixturePath = join(__dirname, 'fixtures', 'vocabulary-smoke.json');
const cleanupPromptPath = join(rootDir, 'src', 'main', 'cleanupPrompt.ts');
const cleanupModel = process.env.WISPER_CLEANUP_MODEL || 'gpt-5.4-mini';
const rawText =
  process.argv.slice(2).join(' ').trim() ||
  'Can you check why the glow fox member sync is failing for the club access flow and whether digital door access card activation is still creating denied cards?';

const apiKey = process.env.OPENAI_API_KEY;

if (!apiKey) {
  console.error('OPENAI_API_KEY is required to run this real OpenAI smoke test.');
  process.exit(1);
}

const [promptSource, vocabularySource] = await Promise.all([
  readFile(cleanupPromptPath, 'utf8'),
  readFile(fixturePath, 'utf8')
]);
const defaultCleanupPrompt = extractDefaultCleanupPrompt(promptSource);
const vocabulary = JSON.parse(vocabularySource);
const instructions = `${defaultCleanupPrompt}\n\n${buildVocabularyHints(rawText, vocabulary)}`;
const client = new OpenAI({ apiKey });

console.log('Raw transcript:');
console.log(rawText);
console.log('\nVocabulary prompt block:');
console.log(buildVocabularyHints(rawText, vocabulary));

const response = await client.responses.create({
  model: cleanupModel,
  instructions,
  input: rawText
});

const cleanedText = response.output_text?.trim() || '';

console.log('\nCleaned output:');
console.log(cleanedText);

if (!cleanedText.includes('Glofox') || !cleanedText.includes('DDA')) {
  console.error('\nExpected cleaned output to include both "Glofox" and "DDA".');
  process.exit(1);
}

console.log('\nVocabulary smoke test passed.');

function extractDefaultCleanupPrompt(source) {
  const match = source.match(/export const DEFAULT_CLEANUP_PROMPT = `([\s\S]*?)`;/);

  if (!match?.[1]) {
    throw new Error('Unable to read DEFAULT_CLEANUP_PROMPT from cleanupPrompt.ts.');
  }

  return match[1];
}

function buildVocabularyHints(rawTranscript, entries) {
  const hints = rankVocabularyEntries(rawTranscript, entries)
    .slice(0, 40)
    .reduce(
      (result, entry) => {
        const hint = formatVocabularyHint(entry);
        const nextLength = result.length + hint.length + 1;

        if (nextLength > 1800) {
          return result;
        }

        result.lines.push(hint);
        result.length = nextLength;
        return result;
      },
      { lines: [], length: 0 }
    ).lines;

  return [
    'Vocab hints:',
    'Format: canonical<-heard-as|context. If heard-as clearly appears, output canonical exactly unless meaning changes.',
    ...hints
  ].join('\n');
}

function rankVocabularyEntries(rawTranscript, entries) {
  const normalizedRawTranscript = normalizeSearchText(rawTranscript);

  return entries
    .map((entry, index) => ({ entry, index, score: scoreVocabularyEntry(normalizedRawTranscript, entry) }))
    .filter(({ entry }) => entry.enabled !== false && String(entry.term || '').trim())
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ entry }) => entry);
}

function scoreVocabularyEntry(normalizedRawTranscript, entry) {
  let score = 0;
  const term = normalizeSearchText(entry.term || '');

  if (term && normalizedRawTranscript.includes(term)) {
    score += 8;
  }

  for (const spokenLike of entry.spokenLike || []) {
    const alias = normalizeSearchText(spokenLike);

    if (alias && normalizedRawTranscript.includes(alias)) {
      score += 6;
    }
  }

  for (const keyword of contextKeywords(entry.context || '')) {
    if (normalizedRawTranscript.includes(keyword)) {
      score += 1;
    }
  }

  return score;
}

function formatVocabularyHint(entry) {
  const term = compactText(entry.term || '', 48);
  const aliases = (entry.spokenLike || [])
    .map((spokenLike) => compactText(spokenLike, 36))
    .filter(Boolean)
    .slice(0, 5);
  const context = compactText(entry.context || '', 90);
  const details = [aliases.length ? `<-${aliases.join(',')}` : '', context ? `|${context}` : ''].join('');

  return `${term}${details}`;
}

function contextKeywords(context) {
  const stopWords = new Set([
    'about',
    'after',
    'and',
    'are',
    'for',
    'from',
    'into',
    'that',
    'the',
    'this',
    'used',
    'when',
    'with'
  ]);

  return normalizeSearchText(context)
    .split(' ')
    .filter((word) => word.length >= 4 && !stopWords.has(word))
    .slice(0, 8);
}

function normalizeSearchText(value) {
  return sanitizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function compactText(value, maxLength) {
  const sanitized = sanitizeText(value);

  if (sanitized.length <= maxLength) {
    return sanitized;
  }

  return sanitized.slice(0, maxLength - 1).trimEnd();
}

function sanitizeText(value) {
  return String(value).replace(/\s+/g, ' ').trim();
}
