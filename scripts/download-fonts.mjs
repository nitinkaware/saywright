import { mkdir, copyFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fontsDir = join(root, 'src/renderer/public/fonts');

async function run(command, args) {
  await execFileAsync(command, args, { stdio: 'inherit' });
}

await mkdir(fontsDir, { recursive: true });

const switzerZip = join(root, '.tmp-switzer.zip');
const scpZip = join(root, '.tmp-source-code-pro.zip');

await run('curl', ['-fsSL', '-o', switzerZip, 'https://api.fontshare.com/v2/fonts/download/switzer']);
await run('unzip', ['-qo', switzerZip, '-d', join(root, '.tmp-switzer')]);
await run('curl', ['-fsSL', '-o', scpZip, 'https://gwfh.mranftl.com/api/fonts/source-code-pro?download=zip']);
await run('unzip', ['-qo', scpZip, '-d', join(root, '.tmp-scp')]);

const switzerWeb = join(root, '.tmp-switzer/Switzer_Complete/Fonts/WEB/fonts');
const scpRegular = join(root, '.tmp-scp/source-code-pro-v31-latin-regular.woff2');

await copyFile(join(switzerWeb, 'Switzer-Regular.woff2'), join(fontsDir, 'pp-neue-montreal-book.woff2'));
await copyFile(join(switzerWeb, 'Switzer-Medium.woff2'), join(fontsDir, 'pp-neue-montreal-medium.woff2'));
await copyFile(join(switzerWeb, 'Switzer-Bold.woff2'), join(fontsDir, 'pp-neue-montreal-bold.woff2'));
await copyFile(scpRegular, join(fontsDir, 'pp-supply-mono-regular.woff2'));

await writeFile(
  join(fontsDir, 'README.txt'),
  [
    'Bundled stand-ins for the Swiss Terminal UI plan:',
    '- pp-neue-montreal-*.woff2: Switzer (Fontshare, free commercial)',
    '- pp-supply-mono-regular.woff2: Source Code Pro (Google Fonts helper)',
    '',
    'Replace with official PP Neue Montreal / PP Supply Mono files from Pangram Pangram when available.'
  ].join('\n')
);

console.log('Fonts installed to src/renderer/public/fonts');
