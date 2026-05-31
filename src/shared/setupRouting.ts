import type { HealthSummary } from './health';
import type { AppSettings } from './settings';

export type StartupView = 'setup' | 'dictate';

export function resolveStartupView(settings: AppSettings, healthSummary: HealthSummary): StartupView {
  return !settings.onboardingCompleted || !healthSummary.requiredReady ? 'setup' : 'dictate';
}
