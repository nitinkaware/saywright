export type AppView = 'setup' | 'dictate' | 'history' | 'usage' | 'settings';

export const APP_VIEWS: AppView[] = ['setup', 'dictate', 'history', 'usage', 'settings'];

export function viewLabel(view: AppView): string {
  switch (view) {
    case 'setup':
      return 'SETUP';
    case 'dictate':
      return 'DICTATE';
    case 'history':
      return 'HISTORY';
    case 'usage':
      return 'USAGE';
    case 'settings':
      return 'SETTINGS';
  }
}
