import { clipboard } from 'electron';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { DeliveryResult, ReturnBehavior } from '../shared/settings';

const execFileAsync = promisify(execFile);

export async function deliverCleanedText(text: string, behavior: ReturnBehavior): Promise<DeliveryResult> {
  clipboard.writeText(text);

  if (behavior !== 'autoPaste') {
    return {
      behavior: 'copy',
      pasted: false,
      message: 'Cleaned text copied to clipboard.'
    };
  }

  if (process.platform !== 'darwin') {
    return {
      behavior,
      pasted: false,
      message: 'Auto-paste is currently macOS-only in this prototype. Text copied instead.'
    };
  }

  try {
    await sleep(80);
    await execFileAsync('osascript', [
      '-e',
      'tell application "System Events" to keystroke "v" using command down'
    ]);

    return {
      behavior,
      pasted: true,
      message: 'Cleaned text pasted into active app.'
    };
  } catch (error) {
    console.warn('Auto-paste failed.', error);
    return {
      behavior,
      pasted: false,
      message: 'Paste failed. Text copied to clipboard.'
    };
  }
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
