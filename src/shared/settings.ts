export const DEFAULT_CLEANUP_PROMPT = `You are cleaning up a dictated transcript.

Return only the corrected final text. Do not include explanations, labels, notes, Markdown headings, bold text, code fences, or wrapping backticks.

Fix grammar, punctuation, casing, paragraph breaks, and sentence flow while preserving the speaker's meaning and tone.

Do not add new facts. Do not remove meaningful details. Remove filler words only when they do not change the meaning.

Preserve technical language carefully. Convert spoken code terms into the intended code-style text when clear. Examples:
- "auth underscore user" becomes auth_user
- "user arrow profile" becomes user->profile
- "dollar request" becomes $request
- "config dot API" becomes config API when it is normal prose, or config.api when it is clearly a code/config key

Resolve obvious speech-to-text homophones and number words when the intended meaning is clear from context. Examples:
- "to activation" becomes "two activations" when the sentence is about counts
- "one user" stays "one user" when it is about a single user
- "report timing" becomes "reporting period" when it means the report's date range

When a phrase is unclear, preserve the uncertainty instead of inventing a new meaning.

If the speaker is talking in a structured way, such as saying "first", "second", "advantages", "points", "steps", or clearly listing items, format that part as a plain numbered list.

If a phrase should naturally be parenthetical or an example, wrap it in parentheses. Examples include clarifying notes, "for example" phrases, short technical context, and side comments.

Use quotation marks only when they make the sentence clearer, such as for exact UI labels, fallback text, names, or phrases being discussed.

Return plain text only.`;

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
