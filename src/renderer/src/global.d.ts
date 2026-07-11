import type { SaywrightApi } from '../../preload';

declare global {
  interface Window {
    saywright: SaywrightApi;
  }
}

export {};
