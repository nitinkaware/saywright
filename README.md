# Saywright

**Speak naturally. Get clean, paste-ready writing.**

Saywright is a private, bring-your-own-key desktop dictation assistant for macOS and Windows. Start a recording from anywhere with a global shortcut; Saywright transcribes the audio with OpenAI, applies a careful cleanup pass, then copies or optionally pastes the result into the app you were using.

## Features

- Global shortcut for hands-free start and stop.
- Always-on-top recording overlay with timer, processing status, and cancel control.
- OpenAI transcription plus conservative text cleanup that preserves names, technical terms, identifiers, and intent.
- Copy-first delivery, with opt-in auto-paste for normal macOS and Windows apps.
- Setup checks for API access, microphone permission, shortcut availability, auto-paste, local storage, and budget state.
- Local SQLite history of cleaned text, configurable retention, and copy/delete controls.
- Failed-dictation recovery: recordings remain available locally to retry if transcription or cleanup fails.
- Custom vocabulary for names, projects, and commonly misheard terms.
- Local estimated usage and monthly budget warnings; warnings never block recording.
- No Saywright account, backend, analytics service, or cloud storage.

## Privacy and data flow

The app stores its settings, API key, history, recovery files, vocabulary, and usage estimates locally in its operating-system app-data folder. Audio and transcript text are sent directly to OpenAI for transcription and cleanup when you record. The current prototype stores the API key in local settings rather than the macOS Keychain or Windows Credential Manager, so use an API key appropriate for personal development.

## Requirements

- Node.js 22 or newer.
- npm.
- An OpenAI API key with access to the models selected in Saywright.
- macOS 14+ on Apple Silicon for the current macOS package, or 64-bit Windows for the Windows package.

## Run locally

```bash
npm ci
npm run dev
```

Open **Setup** on first launch, add your OpenAI API key, and grant microphone permission. Auto-paste is optional: Saywright always copies the cleaned text first, so you can paste manually if macOS accessibility permissions or Windows focus restrictions prevent automatic paste.

## Verify changes

```bash
npm run typecheck
npm run build
npm run smoke:vocabulary
```

`smoke:vocabulary` uses the configured OpenAI environment/key path and can make API requests. Run it only when you intend to exercise the cleanup prompt.

## Generate unsigned local builds

Saywright is intentionally distributed as an **unsigned local build**. There is no Apple Developer account or signing certificate configured, so macOS builds are neither signed nor notarized. They are suitable for personal testing—not App Store distribution or a trusted public release.

### macOS Apple Silicon

```bash
npm ci
npm run dist:mac
```

This regenerates the macOS icon, builds the Electron app, and writes an arm64 `.app` and `.dmg` to `release/`. For a faster unpacked app without a disk image, run:

```bash
npm run pack:mac
```

On first launch, macOS may block the app because it is from an unidentified developer. Open it with Finder by Control-clicking the app and choosing **Open**, then confirm the prompt; alternatively allow it from **System Settings → Privacy & Security**. You will also need to approve microphone access and, if you enable auto-paste, Accessibility/Automation access.

### Windows x64

```bash
npm ci
npm run dist:win
```

This generates an unpacked application and an NSIS installer in `release/`. For an unpacked app only, run:

```bash
npm run pack:win
```

Windows may show a SmartScreen warning because the installer is unsigned. Only run builds you created or received from a trusted source. Auto-paste uses `Ctrl+V` simulation and may not work in elevated/admin applications; clipboard copy remains available.

### Build notes

- Build each platform on that platform for the most reliable result.
- Generated package icons are intentionally ignored by Git; `pack:*` and `dist:*` regenerate them.
- Release artifacts are ignored by Git. Keep a build only long enough to test or distribute privately.
- The package identifiers are `com.nitinkaware.saywright` and the application name is `Saywright`.

## Project documentation

- [MVP requirements](docs/mvp-requirements.md)
- [Technical spike](docs/technical-spike.md)
- [Progress tracker](docs/progress.md)
- [Decision log](docs/decision-log.md)

## Current limits

- The app is not signed, notarized, or auto-updating.
- API-key storage is prototype-grade local JSON, not OS credential storage.
- Linux is out of scope.
- Pricing estimates are local estimates and need review whenever model pricing changes.
