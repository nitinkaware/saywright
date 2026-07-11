export function logTiming(label: string, startedAt: number): void {
  if (process.env.SAYWRIGHT_DEBUG_TIMING !== '1') {
    return;
  }

  console.debug(`[timing] ${label}: ${Date.now() - startedAt}ms`);
}
