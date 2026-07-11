# Saywright Documentation

Saywright is a desktop dictation assistant for macOS and Windows. The core workflow is simple: press a shortcut, speak naturally, transcribe the audio with OpenAI, clean up the raw transcript with an LLM, and return the final text by clipboard copy or supported auto-paste.

This folder tracks the product direction, MVP requirements, progress, implementation decisions, and post-MVP feature direction.

## Documents

- [MVP Requirements](./mvp-requirements.md): initial scope, user workflows, feature requirements, and out-of-scope items.
- [Technical Spike](./technical-spike.md): first prototype scope for proving the dictation loop.
- [Progress Tracker](./progress.md): current status, milestones, and open work.
- [Decision Log](./decision-log.md): technical and product decisions we want to preserve.

## Current Product Goal

Build a personal-use Electron desktop app that makes high-quality dictation available anywhere on the machine, while keeping API keys, user settings, internal cleanup behavior, usage estimates, setup status, and optional history local to the user's device.

The app will use OpenAI for transcription and text cleanup in the MVP. Audio and text must be sent to OpenAI for those steps, but the app should not require a separate Saywright backend, user account, analytics service, or cloud storage.

## Local Build Commands

- macOS Apple Silicon: `npm run pack:mac` for `.app`, `npm run dist:mac` for `.app` plus `.dmg`.
- Windows x64: `npm run pack:win` for an unpacked app, `npm run dist:win` for unpacked app plus NSIS `.exe` installer.

Windows Auto-paste is available in this milestone. It copies first, then simulates `Ctrl+V` in the active app; elevated/admin apps may reject simulated input.
