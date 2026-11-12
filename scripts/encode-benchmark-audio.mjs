import { app, BrowserWindow } from 'electron';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import ts from 'typescript';

// Exercise the production recorder in Chromium using a synthetic audio stream.
// This does not request microphone access or read personal recordings.
const [inputPath, outputPath] = process.argv.slice(2);
app.setPath('userData', dirname(outputPath));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
let window;
async function encode() {
  try {
    await app.whenReady();
    const source = await readFile(new URL('../src/renderer/src/recorder/audioRecorder.ts', import.meta.url), 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 }
    }).outputText.replace('export function createAudioRecorder', 'function createAudioRecorder');
    const bytes = [...await readFile(inputPath)];
    window = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
    await window.loadURL('about:blank');
    const result = await window.webContents.executeJavaScript(`(async () => {
      ${compiled}
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(new Uint8Array(${JSON.stringify(bytes)}).buffer);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const destination = context.createMediaStreamDestination();
      source.connect(destination);
      Object.defineProperty(navigator, 'mediaDevices', { value: {
        getUserMedia: async () => destination.stream
      } });
      await context.resume();
      const result = await new Promise((resolve, reject) => {
        const recorder = createAudioRecorder(async (event) => {
          if (event.kind === 'stopped') resolve({ bytes: [...new Uint8Array(await event.audio.arrayBuffer())], mimeType: event.mimeType });
        });
        recorder.start().then(() => {
          source.onended = () => setTimeout(() => recorder.stop(), 100);
          source.start();
        }).catch(reject);
      });
      await context.close();
      return result;
    })()`, true);
    await writeFile(outputPath, new Uint8Array(result.bytes));
    console.log(JSON.stringify({ capture: 'production MediaRecorder', mimeType: result.mimeType, audioBytes: result.bytes.length }));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    window?.destroy();
    app.quit();
  }
}

// Do not await app.whenReady() at module scope: Electron waits for ESM evaluation.
void encode();
