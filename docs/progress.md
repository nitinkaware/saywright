# Progress Tracker

## Current Phase

Discovery and MVP definition.

## Milestones

| Milestone | Status | Notes |
| --- | --- | --- |
| Product idea captured | Done | Core dictation + transcription + cleanup workflow defined. |
| MVP requirements drafted | Done | Initial MVP requirements added in `docs/mvp-requirements.md`. |
| Technical spike definition | Done | Dictation loop spike added in `docs/technical-spike.md`. |
| Technical architecture draft | In progress | Initial Electron/electron-vite prototype structure created and build-checked. Secure key storage remains future MVP work. |
| Local settings persistence | In progress | API key, models, shortcut, and return behavior can be saved locally. Cleanup instructions are internal app behavior rather than a user-facing setting. API key storage is plain local JSON for prototype speed. |
| Floating recording overlay | In progress | Always-on-top overlay added for recording, processing, done, error, timer, and cancel. Needs hands-on recording validation. |
| Tray/menu bar controls | In progress | Tray menu added with show, start/stop, hide overlay, and quit controls. Close button hides main window so recording can continue from tray/shortcut. |
| UI flow draft | Not started | Need lightweight sketches or written flows for tray, overlay, and settings. |
| OpenAI API spike | In progress | Prototype pipeline added; needs live API-key validation with a real recording. |
| Audio recording spike | In progress | Renderer uses browser `MediaRecorder`; app launches, but microphone recording still needs hands-on validation. |
| Clipboard/paste spike | In progress | Clipboard copy added and build-checked. Opt-in macOS auto-paste added; needs hands-on validation in target apps. |
| Local history database | In progress | SQLite-backed cleaned-text history added with startup migrations, retention limit, and recent-entry copy actions. |
| MVP implementation | In progress | Core dictation, cleanup, return behavior, packaging, and local cleaned-text history are now usable for daily testing. |
| MVP packaging | In progress | macOS arm64 local packaging configured with unsigned `.app` and `.dmg` outputs under `release/`. Windows output remains future work. |

## Immediate Next Steps

1. Validate saved settings after app restart.
2. Decide whether shortcut should remain toggle-only or support press-and-hold.
3. Validate floating overlay behavior during a real recording.
4. Validate tray/menu bar behavior during daily use.
5. Validate generated macOS app from `release/`.

## Risks To Track

| Risk | Impact | Current Thought |
| --- | --- | --- |
| Cross-platform microphone recording may be awkward in Electron | High | Spike early before polishing UI. |
| Global shortcuts can conflict with existing system/app shortcuts | Medium | Make shortcut configurable from MVP. |
| Auto-paste may be inconsistent across apps | Medium | Keep clipboard-first fallback. |
| API key storage differs by OS | Medium | Use OS credential storage through a proven package. |
| Latency may make the app feel slow | High | Keep overlay honest about state and choose fast defaults. |
| Cleanup model may rewrite too much | Medium | Use a conservative default prompt and add modes later. |

## Parking Lot

- Custom vocabulary for names, projects, APIs, and repeated technical terms.
- App-specific modes for Slack, email, browser, IDE, and ticketing tools.
- Command mode for transformations like "make this shorter" or "turn this into a Jira comment."
- Local transcription option for a future privacy-focused version.
- Cost tracking and request history.
