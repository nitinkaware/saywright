import { execFile } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const execFileAsync = promisify(execFile);
const root = resolve(new URL('..', import.meta.url).pathname);
const svgPath = join(root, 'assets/icon.svg');
const buildDir = join(root, 'build');
const iconsetDir = join(buildDir, 'icon.iconset');
const icnsPath = join(buildDir, 'icon.icns');

const iconSizes = [
  { file: 'icon_16x16.png', size: 16 },
  { file: 'icon_16x16@2x.png', size: 32 },
  { file: 'icon_32x32.png', size: 32 },
  { file: 'icon_32x32@2x.png', size: 64 },
  { file: 'icon_128x128.png', size: 128 },
  { file: 'icon_128x128@2x.png', size: 256 },
  { file: 'icon_256x256.png', size: 256 },
  { file: 'icon_256x256@2x.png', size: 512 },
  { file: 'icon_512x512.png', size: 512 },
  { file: 'icon_512x512@2x.png', size: 1024 }
];

await mkdir(buildDir, { recursive: true });
await rm(iconsetDir, { recursive: true, force: true });
await mkdir(iconsetDir, { recursive: true });

await Promise.all(
  iconSizes.map(({ file, size }) =>
    sharp(svgPath)
      .resize(size, size)
      .png()
      .toFile(join(iconsetDir, file))
  )
);

await rm(icnsPath, { force: true });
await execFileAsync('iconutil', ['-c', 'icns', iconsetDir, '-o', icnsPath]);

console.log(`Generated ${icnsPath}`);
