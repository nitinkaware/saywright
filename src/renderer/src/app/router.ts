export type AppView = 'dictate' | 'history' | 'settings';

export const APP_VIEWS: AppView[] = ['dictate', 'history', 'settings'];

export function viewLabel(view: AppView): string {
  switch (view) {
    case 'dictate':
      return 'DICTATE';
    case 'history':
      return 'HISTORY';
    case 'settings':
      return 'SETTINGS';
  }
}
