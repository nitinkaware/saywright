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

export async function getMacPasteTarget(): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync('osascript', ['-l', 'JavaScript', '-e',
      'ObjC.import("AppKit"); $.NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier'
    ], { timeout: 1500 });
    const pid = Number(stdout.trim());
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

export async function pasteIntoActiveApp(targetPid?: number | null): Promise<void> {
  if (process.platform === 'darwin') {
    if (targetPid !== undefined && targetPid !== null) {
      // Restore the recording target if clicking the pill activated Saywright.
      // If another app has taken focus, leave the transcript on the clipboard.
      await execFileAsync('osascript', ['-e', `tell application "System Events"
        set activeProcess to first application process whose frontmost is true
        set activePid to unix id of activeProcess
        if activePid is ${process.pid} and activePid is not ${targetPid} then
          set frontmost of (first application process whose unix id is ${targetPid}) to true
        end if
        if (unix id of first application process whose frontmost is true) is not ${targetPid} then
          error "The original dictation app is no longer focused."
        end if
        keystroke "v" using command down
      end tell`]);
      return;
    }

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
