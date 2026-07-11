export type HealthStatus = 'ready' | 'needsAttention' | 'unavailable' | 'checking';

export type HealthCheckId =
  | 'apiKey'
  | 'microphone'
  | 'shortcut'
  | 'autoPaste'
  | 'storage'
  | 'budget';

export type HealthActionId =
  | 'settings'
  | 'usage'
  | 'testApiKey'
  | 'requestMicrophone'
  | 'promptAccessibility'
  | 'openMicrophoneSettings'
  | 'openAccessibilitySettings';

export interface HealthAction {
  id: HealthActionId;
  label: string;
}

export interface HealthCheckResult {
  id: HealthCheckId;
  label: string;
  status: HealthStatus;
  message: string;
  required: boolean;
  detail?: string;
  actions: HealthAction[];
}

export interface HealthSummary {
  overallStatus: HealthStatus;
  title: string;
  message: string;
  checks: HealthCheckResult[];
  requiredReady: boolean;
}

export type PrivacyPaneTarget = 'microphone' | 'accessibility';

export const EMPTY_HEALTH_SUMMARY: HealthSummary = {
  overallStatus: 'checking',
  title: 'Checking',
  message: 'Checking Saywright setup.',
  checks: [],
  requiredReady: false
};
