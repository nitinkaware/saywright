import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import OpenAI from 'openai';
import ts from 'typescript';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const fixturePath = join(__dirname, 'fixtures', 'vocabulary-smoke.json');
const cleanupModel = process.env.SAYWRIGHT_CLEANUP_MODEL || 'gpt-6-luna';
const cleanupStyle = process.env.SAYWRIGHT_CLEANUP_STYLE || 'default';
const smokeSuite = process.env.SAYWRIGHT_SMOKE_SUITE || 'vocabulary';
const rawText =
  process.argv.slice(2).join(' ').trim() ||
  'Can you check why the glow fox member sync is failing for the club access flow and whether digital door access card activation is still creating denied cards?';

const apiKey = process.env.OPENAI_API_KEY;

if (!apiKey) {
  console.error('OPENAI_API_KEY is required to run this real OpenAI smoke test.');
  process.exit(1);
}

const [promptHarness, vocabularySource] = await Promise.all([
  loadProductionCleanupPromptBuilder(),
  readFile(fixturePath, 'utf8')
]);
const { buildCleanupInstructions, cleanupStyles } = promptHarness;
const vocabulary = JSON.parse(vocabularySource);
const client = new OpenAI({ apiKey });

if (smokeSuite === 'styles') {
  await runStyleSuite();
  process.exit(0);
}

const instructions = buildInstructions({
  rawTranscript: rawText,
  style: cleanupStyle,
  entries: vocabulary
});

console.log('Raw transcript:');
console.log(rawText);
console.log('\nVocabulary hints:', instructions.includes('Vocab hints:') ? 'included' : 'not included');
console.log(`\nCleanup style: ${cleanupStyle}`);

const response = await client.responses.create({
  model: cleanupModel,
  ...(cleanupModel === 'gpt-6-luna' ? { reasoning: { effort: 'none' } } : {}),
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

async function runStyleSuite() {
  const cases = [
    {
      name: 'Work delay',
      raw: 'i think we should not push this today because qa might get confused and maybe after release we can revisit'
    },
    {
      name: 'Neighbor complaint',
      raw: 'hey can you tell building management that the drilling started again at seven and families are still sleeping so this is becoming a real issue'
    },
    {
      name: 'Appointment request',
      raw: 'can you write a message to the dentist saying i may be ten minutes late because traffic near the bridge is completely stuck'
    },
    {
      name: 'Personal reflection',
      raw: 'i feel like i keep saying yes to things and then later i get annoyed because my weekend is gone and i did not actually want to do it'
    },
    {
      name: 'Recipe note',
      raw: 'for the soup next time use less chili oil because it was good but after a few bites it became too much'
    },
    {
      name: 'Travel planning',
      raw: 'for paris maybe skip the big museum on day one because everyone will be tired and just do a walk dinner and early sleep'
    },
    {
      name: 'Feedback note',
      raw: 'tell sam the draft is strong but the opening takes too long to get to the actual point and we should make it sharper'
    },
    {
      name: 'Family logistics',
      raw: 'message dad that i booked the cab for six fifteen but if the flight moves earlier we should leave by five forty five'
    },
    {
      name: 'Health note',
      raw: 'write down that the headache seems worse after coffee but i am not totally sure because sleep was also bad this week'
    },
    {
      name: 'Boundary message',
      raw: 'i want to say no politely because i cannot take on another thing this month but i do not want it to sound rude'
    }
  ];
  let failures = 0;

  for (const testCase of cases) {
    console.log(`\n## ${testCase.name}`);
    console.log(`Raw: ${testCase.raw}`);

    for (const style of cleanupStyles) {
      const response = await client.responses.create({
        model: cleanupModel,
        ...(cleanupModel === 'gpt-6-luna' ? { reasoning: { effort: 'none' } } : {}),
        instructions: buildInstructions({
          rawTranscript: testCase.raw,
          style,
          entries: []
        }),
        input: testCase.raw
      });
      const cleanedText = response.output_text?.trim() || '';

      if (!cleanedText) {
        failures += 1;
      }

      console.log(`\n[${style}]`);
      console.log(cleanedText || '(empty output)');
    }
  }

  if (failures > 0) {
    console.error(`\nStyle smoke suite failed: ${failures} empty outputs.`);
    process.exit(1);
  }

  console.log(`\nStyle smoke suite passed: ${cases.length * cleanupStyles.length} real OpenAI cleanups.`);
}

function buildInstructions({ rawTranscript, style, entries }) {
  return buildCleanupInstructions({
    rawText: rawTranscript,
    cleanupStyle: style,
    vocabulary: entries
  });
}

async function loadProductionCleanupPromptBuilder() {
  const tempDir = await mkdtemp(join(tmpdir(), 'saywright-smoke-'));
  const modules = [
    {
      sourcePath: join(rootDir, 'src', 'shared', 'vocabulary.ts'),
      outputPath: join(tempDir, 'vocabulary.mjs')
    },
    {
      sourcePath: join(rootDir, 'src', 'shared', 'dictation.ts'),
      outputPath: join(tempDir, 'dictation.mjs')
    },
    {
      sourcePath: join(rootDir, 'src', 'main', 'cleanupPrompt.ts'),
      outputPath: join(tempDir, 'cleanupPrompt.mjs'),
      rewrite: (source) =>
        source
          .replace("../shared/vocabulary", './vocabulary.mjs')
          .replace("../shared/dictation", './dictation.mjs')
    }
  ];

  for (const module of modules) {
    const source = await readFile(module.sourcePath, 'utf8');
    const rewrittenSource = module.rewrite ? module.rewrite(source) : source;
    await writeFile(module.outputPath, transpileTypeScript(rewrittenSource), 'utf8');
  }

  const [promptModule, dictationModule] = await Promise.all([
    import(`file://${join(tempDir, 'cleanupPrompt.mjs')}`),
    import(`file://${join(tempDir, 'dictation.mjs')}`)
  ]);

  return {
    buildCleanupInstructions: promptModule.buildCleanupInstructions,
    cleanupStyles: dictationModule.CLEANUP_STYLES
  };
}

function transpileTypeScript(source) {
  return ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
      verbatimModuleSyntax: false
    }
  }).outputText;
}
