import { app, safeStorage } from 'electron';
import { randomUUID } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function loadGroqApiKey(): Promise<string> {
  try {
    const encrypted = await readFile(keyPath());
    const result = await safeStorage.decryptStringAsync(encrypted);
    return result.result;
  } catch {
    return '';
  }
}

export async function saveGroqApiKey(key: string): Promise<void> {
  const path = keyPath();
  if (!key) {
    await removeKeyFile(path);
    return;
  }

  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error('Secure storage is unavailable. Unlock your system key store and try again.');
  }

  const encrypted = await safeStorage.encryptStringAsync(key);
  const pending = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(pending, encrypted, { mode: 0o600, flag: 'wx' });
    await rename(pending, path);
  } finally {
    await removeKeyFile(pending);
  }
}

function keyPath(): string {
  return join(app.getPath('userData'), 'groq-key.enc');
}

async function removeKeyFile(path: string): Promise<void> {
  try {
    await unlink(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}
