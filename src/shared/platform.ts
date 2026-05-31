export type PlatformName = NodeJS.Platform | string;

export function canAutoPasteOnPlatform(platform: PlatformName): boolean {
  return platform === 'darwin' || platform === 'win32';
}

export function isWindowsPlatform(platform: PlatformName): boolean {
  return platform === 'win32';
}
