# Technical Spike: Dictation Loop

## Goal

Prove the core Wisper workflow before investing in polished UX, installers, history, or secure key storage.

The spike should answer one question:

Can an Electron app reliably record speech, send it to OpenAI for transcription, clean the transcript with an OpenAI text model, and return the cleaned text to the user?

## Scope

### In Scope

- Electron app shell.
- macOS-first local validation.
- Windows-compatible architecture.
- Global shortcut to start or stop recording.
- Browser `MediaRecorder` audio capture.
- OpenAI audio transcription request.
- OpenAI cleanup request.
- Clipboard copy of cleaned text.
- Floating always-on-top overlay for recording feedback.
- Tray/menu bar controls for showing the app, toggling recording, hiding the overlay, and quitting.
- Basic visible states:
  - idle
  - recording
  - processing
  - done
  - error
- Basic error handling for microphone permission, missing API key, and API failures.

### Out Of Scope

- Production UI polish.
- Secure API key storage.
- App packaging.
- Signed installers.
- Auto-update.
- Local history.
- Auto-paste into the active app.
- Multiple cleanup modes.
- Custom vocabulary.

## Prototype Decisions

- Use Electron with TypeScript and electron-vite.
- Record audio in the renderer process using `navigator.mediaDevices` and `MediaRecorder`.
- Run OpenAI API calls in the main process.
- Use the operating system clipboard as the default return mechanism for this spike.
- Keep `Copy only` as the default return behavior and allow `Auto-paste` as an opt-in macOS setting.
- Allow API key entry in the prototype UI, with `OPENAI_API_KEY` as a fallback for local development.
- Save the API key in the same local JSON settings file for this prototype only. Replace this with OS credential storage before treating the app as production-ready.

## Default Models For Spike

- Transcription: `whisper-1`
- Cleanup: `gpt-5.5`

These are prototype defaults only. The user can edit both in the UI, and final MVP defaults should be revisited before packaging. `gpt-5.5` is currently chosen for cleanup quality on technical/professional writing; a smaller model can be used later if latency or cost becomes more important.

## Validation Checklist

- App launches locally.
- Microphone permission prompt appears when recording starts.
- Shortcut toggles recording.
- Recording produces a non-empty audio blob.
- OpenAI transcription returns raw text.
- Cleanup request returns improved text.
- Cleaned text is copied to clipboard.
- Auto-paste mode inserts cleaned text into the active macOS text field without submitting it.
- User can manually copy the cleaned text again.
- Missing API key produces a readable error.
- Failed API request produces a readable error.

## Known Risks

- Browser audio MIME type may differ across platforms.
- OpenAI transcription model support may vary by audio format.
- Global shortcut registration can fail if another app owns the shortcut.
- Clipboard return is easier than auto-paste but less magical.
- API key entry in the prototype is not secure storage and must not be treated as production behavior.
- Unsigned local macOS builds may show normal trust, microphone, and automation permission prompts.

## Exit Criteria

The spike is complete when the dictation loop works at least once end to end on macOS and the remaining issues are documented clearly enough to decide the next implementation milestone.
