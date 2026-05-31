export type AppView = 'dictate' | 'history' | 'usage' | 'settings';

export const APP_VIEWS: AppView[] = ['dictate', 'history', 'usage', 'settings'];

export function viewLabel(view: AppView): string {
  switch (view) {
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
