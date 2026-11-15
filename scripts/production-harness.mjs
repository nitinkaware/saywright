import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));

// Compile the real application modules, with isolated storage and optional API doubles.
export async function loadProductionHarness({ vocabulary = [], openaiModule, revision, transcriptionHints = true } = {}) {
  const cache = join(root, 'node_modules', '.cache');
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(join(cache, 'dictation-'));
  const compiled = new Set();

  async function compile(relativePath) {
    const sourcePath = resolve(root, relativePath);
    const outputPath = join(directory, relativePath.replace(/\.ts$/, '.mjs'));
    if (compiled.has(sourcePath)) return outputPath;
    compiled.add(sourcePath);
    await mkdir(dirname(outputPath), { recursive: true });

    let source = revision
      ? execFileSync('git', ['show', `${revision}:${relativePath}`], { cwd: root, encoding: 'utf8' })
      : await readFile(sourcePath, 'utf8');
    if (relativePath === 'src/main/vocabularyStore.ts') {
      source = `export async function loadVocabulary() { return ${JSON.stringify(vocabulary)}; }`;
    }
    if (relativePath === 'src/main/transcriptionVocabulary.ts' && !transcriptionHints) {
      source = 'export function buildTranscriptionHints() { return {}; }';
    }
    source = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 }
    }).outputText;
    const imports = [...source.matchAll(/from ['"]([^'"]+)['"]/g)];
    for (const [, specifier] of imports) {
      if (specifier.startsWith('.')) {
        const dependency = resolve(dirname(sourcePath), `${specifier}.ts`);
        const dependencyRelative = dependency.slice(root.length);
        await compile(dependencyRelative);
        source = source.replaceAll(`'${specifier}'`, `'${specifier}.mjs'`)
          .replaceAll(`"${specifier}"`, `"${specifier}.mjs"`);
      } else if (specifier === 'electron') {
        source = source.replaceAll("'electron'", "'./electron-stub.mjs'");
        await writeFile(join(dirname(outputPath), 'electron-stub.mjs'),
          `export const app = { getPath: () => ${JSON.stringify(directory)} };
           export const clipboard = { writeText() {} };
           export const ipcMain = globalThis.dictationTestIpc;`);
      } else if (specifier === 'openai' && openaiModule) {
        source = source.replaceAll("'openai'", JSON.stringify(pathToFileURL(openaiModule).href));
      }
    }
    await writeFile(outputPath, source);
    return outputPath;
  }

  return {
    async importModule(relativePath) {
      return import(pathToFileURL(await compile(relativePath)).href);
    },
    dispose: () => rm(directory, { recursive: true, force: true })
  };
}
