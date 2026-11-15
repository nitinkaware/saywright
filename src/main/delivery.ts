import { clipboard } from 'electron';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { DeliveryResult, ReturnBehavior } from '../shared/settings';

const execFileAsync = promisify(execFile);

export async function deliverCleanedText(
  text: string, behavior: ReturnBehavior, paste: () => Promise<void> = pasteIntoActiveApp
): Promise<DeliveryResult> {
  clipboard.writeText(text);

  if (behavior !== 'autoPaste') {
    return {
      behavior: 'copy',
      pasted: false,
      message: 'Cleaned text copied to clipboard.'
    };
  }

  try {
    await sleep(80);
    await paste();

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

export async function pasteIntoActiveApp(): Promise<void> {
  if (process.platform === 'darwin') {
    await execFileAsync('osascript', [
      '-e',
      'tell application "System Events" to keystroke "v" using command down'
    ]);
    return;
  }

  if (process.platform === 'win32') {
    await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      "$shell = New-Object -ComObject WScript.Shell; $shell.SendKeys('^v')"
    ]);
    return;
  }

  throw new Error('Auto-paste is not supported on this platform.');
}
