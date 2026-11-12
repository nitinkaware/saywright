export function extensionFromMimeType(mimeType: string): string {
  const type = mimeType.split(';')[0].trim().toLowerCase();
  switch (type) {
    case 'audio/mp4': case 'audio/x-m4a': return 'mp4';
    case 'audio/wav': case 'audio/x-wav': return 'wav';
    case 'audio/mpeg': case 'audio/mp3': return 'mp3';
    case 'audio/ogg': return 'ogg';
    default: return 'webm';
  }
}
