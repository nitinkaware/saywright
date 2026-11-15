import { app } from 'electron';
import { createAppState } from '../src/main/appState';
import { registerDictationIpc } from '../src/main/ipc/dictation';
import { bootstrapApp, registerIpcHandlers, teardownApp } from '../src/main/ipc/handlers';
import { createMainWindow } from '../src/main/windows/mainWindow';
import { createOverlayWindow } from '../src/main/windows/overlayWindow';
import { createDictationBenchmark } from './dictationBenchmark';

const benchmark = createDictationBenchmark();
const state = createAppState();
registerIpcHandlers(state);
const closeLiveDictation = registerDictationIpc(state, {
  profile: () => benchmark.profile,
  observe: (event) => benchmark.observe(event),
  paste: () => benchmark.paste()
});

app.whenReady().then(async () => {
  await bootstrapApp(state);
  createMainWindow(state);
  createOverlayWindow(state);
  await benchmark.run(state);
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Benchmark failed.');
  process.exitCode = 1;
}).finally(() => {
  state.isQuitting = true;
  closeLiveDictation();
  teardownApp(state);
  app.exit(process.exitCode ? 1 : 0);
});
