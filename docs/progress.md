# Progress Tracker

## Current Phase

MVP achieved; improving product reliability, setup clarity, and daily-use quality.

## Milestones

| Milestone | Status | Notes |
| --- | --- | --- |
| Product idea captured | Done | Core dictation + transcription + cleanup workflow defined. |
| MVP requirements drafted | Done | Initial MVP requirements added in `docs/mvp-requirements.md`. |
| Technical spike definition | Done | Dictation loop spike added in `docs/technical-spike.md`. |
| Technical architecture draft | In progress | Initial Electron/electron-vite prototype structure created and build-checked. Secure key storage remains future MVP work. |
| Local settings persistence | Done | API key, models, shortcut, return behavior, budget settings, and onboarding state are saved locally. Cleanup instructions remain internal app behavior. API key storage is plain local JSON for prototype speed. |
| Floating recording overlay | Done | A floating pill shows the waveform and the Stop and Cancel controls. The Dictate view shows the timer. |
| Tray/menu bar controls | Done | Tray menu supports show, start/stop, hide overlay, return behavior toggle where available, and quit controls. Close button hides main window. |
| Main window UI | Done | The sidebar links to Dictate, History, Usage, Settings, and Setup. The app follows the system light or dark appearance. |
| OpenAI API spike | Done | Main-process pipeline transcribes audio and cleans text with OpenAI. Setup now includes an explicit API-key test action. |
| Audio recording spike | Done | Renderer uses browser `MediaRecorder`; microphone readiness is exposed in Setup. |
| Clipboard/paste spike | Done | Copy-only return behavior is default on all platforms. Opt-in auto-paste copies first, then simulates paste with fallback messaging on macOS and Windows. |
| Local history database | Done | SQLite-backed cleaned-text history uses startup migrations, retention limit, recent-entry copy/delete, and usage fields. |
| Failed dictation recovery | Done | Failed recordings are kept locally for retry, successful recordings remove temporary audio, and cleanup-stage failures retry from saved raw transcript. |
| Usage and budget tracking | Done | Local estimated usage is tracked per dictation, with today/month totals, model split, and warn-only monthly budget. |
| Setup and health check | Done | Setup tab reports API key, microphone, shortcut, auto-paste, storage, and budget readiness with active fix/test actions. |
| MVP implementation | Done | Core dictation, cleanup, return behavior, packaging, local history, usage tracking, and setup readiness are usable for daily testing. |
| MVP packaging | In progress | macOS arm64 local packaging outputs unsigned `.app` and `.dmg`. Windows x64 packaging outputs an unpacked app and NSIS installer. Both are unsigned local builds under `release/`. |
| Prompt clarity tuning | Done | Default cleanup prompt includes intent-preserving clarity rules without meaning drift. |

## Immediate Next Steps

1. Manually validate failed-dictation recovery in the packaged app, including cleanup-only retry using `SAYWRIGHT_SIMULATE_CLEANUP_FAILURE=1` in dev.
2. Manually validate Setup tab actions on a packaged app: API-key test, microphone request, Accessibility prompt, and privacy-pane links.
3. Generate and smoke-test fresh macOS and Windows builds after recovery and packaging changes.
4. Spot-check real dictations after prompt changes for clarity gain without meaning drift.
5. Decide when to move API key storage from local JSON to OS credential storage.
6. Validate Windows auto-paste with a real Windows user in browser, chat, editor, and admin/elevated app scenarios.

## Risks To Track

| Risk | Impact | Current Thought |
| --- | --- | --- |
| Cross-platform microphone recording may be awkward in Electron | High | Spike early before polishing UI. |
| Global shortcuts can conflict with existing system/app shortcuts | Medium | Make shortcut configurable from MVP. |
| Auto-paste may be inconsistent across apps | Medium | Keep clipboard-first fallback. |
| Windows auto-paste may be blocked in elevated apps | Medium | Keep clipboard-first fallback and validate normal desktop apps before considering a native helper. |
| API key storage differs by OS | Medium | Use OS credential storage through a proven package. |
| Latency may make the app feel slow | High | Keep overlay honest about state and choose fast defaults. |
| Failed OpenAI or cleanup calls can force the user to repeat long dictation | High | Save recovery audio in parallel, keep failed runs retryable, and delete successful audio by default. |
| Cleanup model may rewrite too much | Medium | Use a conservative default prompt and add modes later. |
| Local pricing registry can become stale | Medium | Keep pricing isolated in the model registry and update it during release checks. |
| OS permission detection may vary by macOS/Windows version | Medium | Setup should report graceful limited states and provide manual settings links. |

## Parking Lot

- Custom vocabulary for names, projects, APIs, and repeated technical terms.
- Raw transcript storage in normal completed history for offline prompt comparison.
- App-specific modes for Slack, email, browser, IDE, and ticketing tools.
- Command mode for transformations like "make this shorter" or "turn this into a Jira comment."
- Local transcription option for a future privacy-focused version.
- Signed/notarized macOS distribution and Windows installer.
