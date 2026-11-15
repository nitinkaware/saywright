import type { VocabularyEntry } from '../shared/vocabulary';
import { LIVE_TRANSCRIPTION_MODEL } from '../shared/modelRegistry';

export function buildTranscriptionHints(
  model: string,
  vocabulary: VocabularyEntry[]
): { keywords?: string[]; prompt?: string } {
  const terms: string[] = [];
  const seen = new Set<string>();
  const supportsKeywords = model === 'gpt-transcribe' || model === LIVE_TRANSCRIPTION_MODEL;
  const byteLimit = supportsKeywords ? 1800 : 200;
  let bytes = 0;

  for (const entry of vocabulary) {
    const term = entry.term.trim();
    if (!entry.enabled || !term || /[<>\r\n]/u.test(term)) continue;
    const key = term.toLowerCase();
    const size = Buffer.byteLength(term, 'utf8') + (terms.length ? 2 : 0);
    if (seen.has(key) || term.length > 120 || bytes + size > byteLimit) continue;
    terms.push(term);
    seen.add(key);
    bytes += size;
    if (terms.length === 40) break;
  }

  if (!terms.length) return {};
  return supportsKeywords ? { keywords: terms } : { prompt: terms.join(', ') };
}
