import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(new URL('..', import.meta.url).pathname);
const svgPath = join(root, 'assets/icon.svg');
const buildDir = join(root, 'build');
const icoPath = join(buildDir, 'icon.ico');
const sizes = [16, 24, 32, 48, 64, 128, 256];

await mkdir(buildDir, { recursive: true });

const images = await Promise.all(
  sizes.map(async (size) => ({
    size,
    bytes: await sharp(svgPath)
      .resize(size, size)
      .png()
      .toBuffer()
  }))
);

const headerSize = 6;
const entrySize = 16;
let offset = headerSize + images.length * entrySize;
const header = Buffer.alloc(offset);

header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);

images.forEach((image, index) => {
  const entryOffset = headerSize + index * entrySize;
  header.writeUInt8(image.size === 256 ? 0 : image.size, entryOffset);
  header.writeUInt8(image.size === 256 ? 0 : image.size, entryOffset + 1);
  header.writeUInt8(0, entryOffset + 2);
  header.writeUInt8(0, entryOffset + 3);
  header.writeUInt16LE(1, entryOffset + 4);
  header.writeUInt16LE(32, entryOffset + 6);
  header.writeUInt32LE(image.bytes.length, entryOffset + 8);
  header.writeUInt32LE(offset, entryOffset + 12);
  offset += image.bytes.length;
});

await writeFile(icoPath, Buffer.concat([header, ...images.map((image) => image.bytes)]));

console.log(`Generated ${icoPath}`);
