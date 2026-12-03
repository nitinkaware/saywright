import { nativeImage, type NativeImage } from 'electron';

const SAYWRIGHT_STROKE = [
  [13, 4.8], [11.5, 3.7], [9.6, 3.25], [7.8, 3.55], [6.3, 4.3],
  [5.5, 5.5], [5.6, 6.6], [6.6, 7.6], [8.4, 8.3], [10.6, 9],
  [12.2, 9.9], [12.9, 11.1], [12.8, 12.5], [11.9, 13.7],
  [10.3, 14.4], [8.4, 14.65], [6.5, 14.15], [5.1, 13.15]
] as const;

export function createTrayIcon(): NativeImage {
  const scaleFactor = 2;
  const logicalSize = 18;
  const pixelSize = logicalSize * scaleFactor;
  const bitmap = Buffer.alloc(pixelSize * pixelSize * 4);

  for (let index = 1; index < SAYWRIGHT_STROKE.length; index += 1) {
    const start = SAYWRIGHT_STROKE[index - 1];
    const end = SAYWRIGHT_STROKE[index];
    drawSoftLine(bitmap, pixelSize, scaleFactor, start, end);
  }

  const icon = nativeImage.createFromBitmap(bitmap, { width: pixelSize, height: pixelSize, scaleFactor });

  if (process.platform === 'darwin') {
    icon.setTemplateImage(true);
  }

  return icon;
}

function drawSoftLine(
  bitmap: Buffer,
  size: number,
  scaleFactor: number,
  [x1, y1]: readonly [number, number],
  [x2, y2]: readonly [number, number]
): void {
  const radius = 1.15;
  const left = Math.floor((Math.min(x1, x2) - radius - 1) * scaleFactor);
  const top = Math.floor((Math.min(y1, y2) - radius - 1) * scaleFactor);
  const right = Math.ceil((Math.max(x1, x2) + radius + 1) * scaleFactor);
  const bottom = Math.ceil((Math.max(y1, y2) + radius + 1) * scaleFactor);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;

  for (let pixelY = top; pixelY <= bottom; pixelY += 1) {
    for (let pixelX = left; pixelX <= right; pixelX += 1) {
      const logicalX = (pixelX + 0.5) / scaleFactor;
      const logicalY = (pixelY + 0.5) / scaleFactor;
      const segmentPosition = lengthSquared === 0 ? 0 : clamp(((logicalX - x1) * dx + (logicalY - y1) * dy) / lengthSquared, 0, 1);
      const closestX = x1 + segmentPosition * dx;
      const closestY = y1 + segmentPosition * dy;
      const distance = Math.hypot(logicalX - closestX, logicalY - closestY);
      const coverage = clamp(radius + 0.5 - distance, 0, 1);

      if (coverage > 0) {
        blendTemplatePixel(bitmap, size, pixelX, pixelY, Math.round(255 * coverage));
      }
    }
  }
}

function blendTemplatePixel(bitmap: Buffer, size: number, x: number, y: number, alpha: number): void {
  if (x < 0 || y < 0 || x >= size || y >= size) {
    return;
  }

  const offset = (y * size + x) * 4;
  bitmap[offset] = 0;
  bitmap[offset + 1] = 0;
  bitmap[offset + 2] = 0;
  bitmap[offset + 3] = Math.max(bitmap[offset + 3], alpha);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
