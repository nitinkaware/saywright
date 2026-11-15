import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import { resolve } from 'node:path';

export default defineConfig(({ mode }) => ({
  main: {
    build: {
      outDir: resolve(__dirname, mode === 'benchmark' ? 'out/benchmark/main' : 'out/main'),
      rollupOptions: {
        input: resolve(__dirname, mode === 'benchmark' ? 'scripts/benchmarkApp.ts' : 'src/main/index.ts')
      }
    }
  },
  preload: {
    build: {
      outDir: resolve(__dirname, mode === 'benchmark' ? 'out/benchmark/preload' : 'out/preload'),
      rollupOptions: {
        input: resolve(__dirname, 'src/preload/index.ts')
      }
    }
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    plugins: [react()],
    publicDir: resolve(__dirname, 'src/renderer/public'),
    build: {
      outDir: resolve(__dirname, mode === 'benchmark' ? 'out/benchmark/renderer' : 'out/renderer'),
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          overlay: resolve(__dirname, 'src/renderer/overlay.html')
        }
      }
    }
  }
}));
