export const APP_VIEWS = ['dictate', 'history', 'usage', 'settings', 'setup'] as const;

export type AppView = (typeof APP_VIEWS)[number];

const VIEW_LABELS: Record<AppView, string> = {
  dictate: 'Dictate',
  history: 'History',
  usage: 'Usage',
  settings: 'Settings',
  setup: 'Setup'
};

export function viewLabel(view: AppView): string {
  return VIEW_LABELS[view];
}
