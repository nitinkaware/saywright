export const DEFAULT_CLEANUP_PROMPT = `Clean up the transcript into polished text.
Preserve the speaker's intent.
Do not add new information.
Keep technical words, names, APIs, commands, code identifiers, and product names intact.
Fix punctuation, casing, grammar, and paragraph breaks.
Remove filler words only when they do not change meaning.
Return only the final cleaned text.`;

export interface AppSettings {
  apiKey: string;
  shortcut: string;
  transcriptionModel: string;
  cleanupModel: string;
  cleanupInstructions: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  apiKey: '',
  shortcut: 'CommandOrControl+Shift+Space',
  transcriptionModel: 'whisper-1',
  cleanupModel: 'gpt-4o-mini',
  cleanupInstructions: DEFAULT_CLEANUP_PROMPT
};

export interface SaveSettingsResult {
  settings: AppSettings;
  shortcutRegistered: boolean;
}
