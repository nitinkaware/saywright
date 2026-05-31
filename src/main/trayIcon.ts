import { nativeImage, type NativeImage } from 'electron';

export function createTrayIcon(): NativeImage {
  const scaleFactor = 2;
  const logicalSize = 18;
  const pixelSize = logicalSize * scaleFactor;
  const bitmap = Buffer.alloc(pixelSize * pixelSize * 4);

  drawSoftLine(bitmap, pixelSize, scaleFactor, 3.1, 4.6, 5.9, 13.7, 1.25, 235);
  drawSoftLine(bitmap, pixelSize, scaleFactor, 5.9, 13.7, 9, 7.3, 1.25, 235);
  drawSoftLine(bitmap, pixelSize, scaleFactor, 9, 7.3, 12.1, 13.7, 1.25, 235);
  drawSoftLine(bitmap, pixelSize, scaleFactor, 12.1, 13.7, 14.9, 4.6, 1.25, 235);
  drawRoundedBar(bitmap, pixelSize, scaleFactor, 4.6, 7.8, 1.5, 4.6, 0.75, 185);
  drawRoundedBar(bitmap, pixelSize, scaleFactor, 8.25, 5.2, 1.5, 7.2, 0.75, 185);
  drawRoundedBar(bitmap, pixelSize, scaleFactor, 11.9, 7.8, 1.5, 4.6, 0.75, 185);

  const icon = nativeImage.createFromBitmap(bitmap, { width: pixelSize, height: pixelSize, scaleFactor });

  if (process.platform === 'darwin') {
    icon.setTemplateImage(true);
  }

  return icon;
}

function drawRoundedBar(
  bitmap: Buffer,
  size: number,
  scaleFactor: number,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  alpha: number
): void {
  const left = Math.floor((x - radius) * scaleFactor);
  const top = Math.floor((y - radius) * scaleFactor);
  const right = Math.ceil((x + width + radius) * scaleFactor);
  const bottom = Math.ceil((y + height + radius) * scaleFactor);

  for (let pixelY = top; pixelY <= bottom; pixelY += 1) {
    for (let pixelX = left; pixelX <= right; pixelX += 1) {
      const logicalX = (pixelX + 0.5) / scaleFactor;
      const logicalY = (pixelY + 0.5) / scaleFactor;
      const closestX = clamp(logicalX, x + radius, x + width - radius);
      const closestY = clamp(logicalY, y + radius, y + height - radius);
      const distance = Math.hypot(logicalX - closestX, logicalY - closestY);
      const coverage = clamp(radius + 0.5 - distance, 0, 1);

      if (coverage > 0) {
        blendTemplatePixel(bitmap, size, pixelX, pixelY, Math.round(alpha * coverage));
      }
    }
  }
}

function drawSoftLine(
  bitmap: Buffer,
  size: number,
  scaleFactor: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  radius: number,
  alpha: number
): void {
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
        blendTemplatePixel(bitmap, size, pixelX, pixelY, Math.round(alpha * coverage));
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
