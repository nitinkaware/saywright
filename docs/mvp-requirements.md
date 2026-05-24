# MVP Requirements

## Product Summary

Wisper is a desktop app for macOS and Windows that turns spoken input into clean, usable text. A user starts recording with a global shortcut, speaks naturally, and the app transcribes the audio using OpenAI. The raw transcript is then sent to an OpenAI text model for cleanup before being copied or pasted into the active app.

The MVP should feel fast, private, and keyboard-friendly.

## MVP Goal

Deliver one polished dictation loop:

1. User triggers recording from anywhere on the system.
2. App records audio locally.
3. App sends the audio to OpenAI transcription.
4. App sends the raw transcript to an OpenAI text model for cleanup.
5. App returns the cleaned text to the user by copying or pasting it.

## Target Platforms

- macOS
- Windows

Linux is intentionally out of scope for the first version.

## Primary User

The initial user is a developer or knowledge worker who writes many messages, notes, tickets, PR comments, and emails during the day and wants to speak naturally instead of typing everything manually.

## Core Workflow

### Start Recording

- User starts recording using a global keyboard shortcut.
- The shortcut should work even when another app is focused.
- The app should provide a small visual indicator that recording is active.
- User can stop recording using the same shortcut, a second shortcut, or a visible stop control.
- User can cancel a recording before it is processed.

### Transcribe Audio

- After recording stops, the app sends the captured audio to OpenAI transcription.
- The app should show a processing state while transcription is running.
- The app should handle API failures gracefully and keep the user's recording state understandable.

### Clean Up Text

- The raw transcript is sent to an OpenAI text model for correction and clarification.
- The default cleanup mode should:
  - Fix punctuation, grammar, casing, and sentence flow.
  - Remove obvious filler words.
  - Preserve the user's meaning.
  - Avoid inventing facts.
  - Avoid changing technical terms unnecessarily.

### Return Text

- MVP should support copying the cleaned text to clipboard.
- MVP should support opt-in auto-paste into the active app on macOS if technically reliable.
- If auto-paste is unreliable on either platform, clipboard-first behavior is acceptable for MVP.
- The user should be able to see the final cleaned text before or after it is returned.

## MVP Features

### Required

- Electron desktop app.
- macOS and Windows support.
- System tray or menu bar presence.
- Global shortcut configuration.
- Audio recording.
- OpenAI API key entry.
- Secure local API key storage using the operating system credential store where possible.
- OpenAI transcription request.
- OpenAI cleanup request.
- Default cleanup prompt.
- Copy cleaned text to clipboard.
- Basic settings screen.
- Basic error states for missing API key, microphone permission, transcription failure, cleanup failure, and network failure.

### Strongly Preferred

- Auto-paste into active app.
- Small floating recording overlay.
- Recording timer.
- Cancel current recording.
- Model selection for transcription and cleanup.
- Minimal local history for cleaned text.

### Nice To Have After MVP

- App-specific cleanup modes.
- Custom vocabulary.
- Multiple prompt presets.
- Preview-before-paste mode.
- Undo last paste.
- Cost estimate per request.
- Streaming transcription.
- Local transcription option.
- Auto-update and signed installers.
- Custom cleanup modes or prompt presets, if we decide they should be exposed later.

## Settings

The MVP settings screen should include:

- OpenAI API key.
- Global shortcut.
- Transcription model.
- Cleanup model.
- Default return behavior:
  - Copy to clipboard.
  - Auto-paste into active app.
  - Preview then copy/paste.
- History entries to keep, defaulting to 50 with a hard cap of 300.

## Internal Cleanup Prompt Direction

The default cleanup instructions are product behavior and should not be exposed as editable end-user settings in the MVP.

The cleanup model should receive clear instructions:

- Return only the corrected final text.
- Do not return explanations, labels, Markdown headings, bold text, code fences, or wrapping backticks.
- Clean up the transcript into polished plain text.
- Preserve the speaker's intent.
- Do not add new information.
- Prefer faithful correction over broad rewriting; keep clear wording concise instead of making it more formal or verbose.
- Use readable line breaks for longer dictation, splitting on topic shifts, questions, examples, guidance, and new points without adding a blank line after every sentence.
- Put short greetings, thanks, or openers on their own line when they are followed by the actual message body.
- Keep technical words, names, APIs, commands, code identifiers, and product names intact.
- Convert clearly spoken code language into the intended code-style text, such as "auth underscore user" to `auth_user`.
- Preserve domain terms, quoted fallback labels, and abbreviations like Glofox, "Unknown Club", DB, UX, API, and ID.
- Resolve obvious speech-to-text homophones and number words when the intended meaning is clear, such as "to activation" to "two activations" in a count-related sentence.
- Preserve uncertainty when a phrase is genuinely unclear instead of inventing meaning.
- Fix punctuation, casing, grammar, and paragraph breaks.
- Remove filler words only when they do not change meaning.
- Use plain numbered lists when the user's speech clearly introduces points, steps, advantages, or a structured list.
- Use a plain label plus separate item lines for status/work updates; do not merge short work items into one sentence.
- Use parentheses for natural clarifications, examples, short technical context, and side comments.

## Privacy Requirements

- No Wisper account is required.
- No Wisper backend is required.
- API key is stored locally.
- Settings are stored locally.
- Cleanup instructions are internal app behavior rather than an exposed prompt preset.
- Local history stores cleaned text only, not raw transcripts.
- Audio and transcript data are sent to OpenAI because transcription and cleanup require OpenAI API calls in the MVP.
- The app should communicate this clearly in onboarding or settings.

## Non-Goals For MVP

- Linux support.
- Team accounts.
- Cloud sync.
- Wisper-hosted API proxy.
- Billing system.
- Plugin marketplace.
- Fully offline transcription.
- Mobile app.
- Browser extension.
- Collaboration features.

## Success Criteria

The MVP is successful if:

- The user can dictate into any normal text field using a shortcut-driven flow.
- The final text is noticeably better than raw transcription.
- The app can be used without touching the mouse for the common path.
- The app does not require a backend controlled by us.
- The privacy model is easy to understand.
- The app feels reliable enough for daily personal use.

## Open Questions

- Should the first shortcut be press-and-hold, toggle, or both?
- Should the first release default to auto-paste or clipboard-only?
- Should local history be enabled or disabled by default?
- Which OpenAI transcription and cleanup models should be the default?
- How much of the recording and processing state should be visible in the overlay?
- Should the app support multiple cleanup modes in MVP, or only one strong default mode?
