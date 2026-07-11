# Technical Spike: Dictation Loop

## Goal

Prove the core Saywright workflow before investing in production distribution, secure key storage, or advanced prompt quality tooling.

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
- Clipboard copy on macOS and Windows, with opt-in macOS auto-paste of cleaned text.
- Floating always-on-top overlay for recording feedback.
- Tray/menu bar controls for showing the app, toggling recording, hiding the overlay, and quitting.
- Basic visible states:
  - idle
  - recording
  - processing
  - done
  - error
- Basic error handling for microphone permission, missing API key, and API failures.
- Local cleaned-text history.
- Local estimated usage and monthly budget warnings.
- Setup health checks for core permissions and configuration.

### Out Of Scope

- Production UI polish.
- Secure API key storage.
- Signed/notarized production app packaging.
- Signed installers.
- Auto-update.
- Multiple cleanup modes.
- Custom vocabulary.
- Prompt eval tooling.

## Prototype Decisions

- Use Electron with TypeScript and electron-vite.
- Record audio in the renderer process using `navigator.mediaDevices` and `MediaRecorder`.
- Run OpenAI API calls in the main process.
- Use the operating system clipboard as the default return mechanism, with opt-in macOS and Windows auto-paste.
- Keep `Copy only` as the default return behavior.
- Allow API key entry in the prototype UI, with `OPENAI_API_KEY` as a fallback for local development.
- Save the API key in the same local JSON settings file for this prototype only. Replace this with OS credential storage before broader distribution.
- Use SQLite for cleaned-text history and local usage estimates.
- Keep Setup health checks local by default; only test the OpenAI API key when the user explicitly clicks the test action.
- Keep failed-dictation recovery off the happy-path latency budget: OpenAI should use the in-memory audio while the local recovery file is saved in parallel.

## Default Models For Spike

- Transcription: `whisper-1`
- Cleanup: `gpt-5.4-mini`

These are prototype defaults only. The user selects models from registry-backed dropdowns so local usage estimates can map selected models to known pricing. `gpt-5.4-mini` is currently chosen for a stronger quality/cost balance on technical and professional writing cleanup.

## Validation Checklist

- App launches locally.
- Microphone permission prompt appears when recording starts.
- Shortcut toggles recording.
- Recording produces a non-empty audio blob.
- OpenAI transcription returns raw text.
- Cleanup request returns improved text.
- Cleaned text is copied to clipboard.
- Auto-paste mode inserts cleaned text into the active macOS or Windows text field without submitting it.
- Windows Auto-paste copies first, then simulates `Ctrl+V` in the active app.
- User can manually copy the cleaned text again.
- Missing API key produces a readable error.
- Failed API request produces a readable error.
- Setup tab reports API key, microphone, shortcut, auto-paste, storage, and budget readiness.
- Usage tab reports estimated today/month cost and budget status.
- History tab surfaces failed recovery recordings with retry/delete actions.

## Known Risks

- Browser audio MIME type may differ across platforms.
- OpenAI transcription model support may vary by audio format.
- Global shortcut registration can fail if another app owns the shortcut.
- Clipboard return is easier than auto-paste but less magical.
- Windows Auto-paste can be blocked by elevated/admin app boundaries.
- API key entry in the prototype is not secure storage and must not be treated as production behavior.
- Unsigned local macOS and Windows builds may show normal trust, microphone, and automation/security prompts.
- Local pricing estimates depend on maintaining current model pricing in the registry.

## Exit Criteria

The spike is complete when the dictation loop works end to end on macOS and Windows builds, Setup can report readiness, and the remaining production issues are documented clearly enough to decide the next implementation milestone.
