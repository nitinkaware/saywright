import type { WisperApi } from '../../preload';

declare global {
  interface Window {
    wisper: WisperApi;
  }
}

export {};
