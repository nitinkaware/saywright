import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadProductionHarness } from './production-harness.mjs';

const entry = (term, enabled = true) => ({ term, enabled, spokenLike: ['wrong spelling'], context: 'not a recognition instruction' });

test('recognition hints use bounded, unique enabled canonical terms', async () => {
  const harness = await loadProductionHarness();
  try {
    const { buildTranscriptionHints } = await harness.importModule('src/main/transcriptionVocabulary.ts');
    const vocabulary = [entry(' Glofox '), entry('glofox'), entry('Disabled', false),
      entry(''), entry('bad\nterm'), entry('<invalid>'), entry('x'.repeat(121)), entry('Laravel')];
    assert.deepEqual(buildTranscriptionHints('gpt-transcribe', vocabulary), { keywords: ['Glofox', 'Laravel'] });
    for (const model of ['whisper-1', 'gpt-4o-transcribe', 'gpt-4o-mini-transcribe']) {
      assert.deepEqual(buildTranscriptionHints(model, vocabulary), { prompt: 'Glofox, Laravel' });
      const hint = buildTranscriptionHints(model, Array.from({ length: 100 }, (_, i) => entry(`项目${i}`)));
      assert.ok(Buffer.byteLength(hint.prompt, 'utf8') <= 200);
    }
    const many = Array.from({ length: 100 }, (_, i) => entry(`Project${i}`));
    assert.equal(buildTranscriptionHints('gpt-transcribe', many).keywords.length, 40);
    const long = Array.from({ length: 100 }, (_, i) => entry(`Project${i}${'a'.repeat(90)}`));
    assert.ok(Buffer.byteLength(buildTranscriptionHints('gpt-transcribe', long).keywords.join(', ')) <= 1800);
    assert.deepEqual(buildTranscriptionHints('gpt-transcribe', []), {});
    assert.deepEqual(buildTranscriptionHints('whisper-1', [entry('Disabled', false)]), {});
  } finally { await harness.dispose(); }
});
