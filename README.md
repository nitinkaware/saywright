# Saywright

**Speak naturally. Get clean, paste-ready writing.**

Saywright is a private, bring-your-own-key desktop dictation assistant for macOS and Windows. Start a recording from anywhere with a global shortcut; Saywright transcribes the audio with OpenAI, applies a careful cleanup pass, then copies or optionally pastes the result into the app you were using.

## Features

- System light and dark appearance, with grouped settings and keyboard navigation.
- Global shortcut for hands-free start and stop.
- Bottom-center recording pill with a soft start cue, a voice-reactive waveform, and Stop and Cancel controls. The pill shows a moving waveform during processing and closes after delivery. The timer is in the Dictate view.
- OpenAI transcription plus conservative text cleanup that preserves names, technical terms, identifiers, and intent.
- Copy-first delivery, with opt-in auto-paste for normal macOS and Windows apps.
- Setup checks for API access, microphone permission, shortcut availability, auto-paste, local storage, and budget state.
- Local SQLite history of cleaned text, configurable retention, and copy/delete controls.
- Failed-dictation recovery: recordings remain available locally to retry if transcription or cleanup fails.
- Custom vocabulary for names, projects, and commonly misheard terms, applied during both speech recognition and cleanup.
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
npm run test:pipeline
npm run smoke:vocabulary
```

`smoke:vocabulary` uses the configured OpenAI environment/key path and can make API requests. Run it only when you intend to exercise the cleanup prompt.

## Models and response speed

Live is the default transcription mode. It streams audio to `gpt-live-transcribe` while you speak, with noise reduction off. If the live connection fails, Saywright sends the saved recording to the selected file model, which defaults to `gpt-transcribe`. Choose **Settings → Models → Transcription mode** to switch to file upload. The default cleanup model is `gpt-6-luna` with reasoning effort set to `none`. Live mode uses Luna Fast.

To try Groq, save and test your key in **Settings → Account**, then select **Qwen 3.8 27B (Groq)** under **Settings → Models → Cleanup model**. Groq receives transcript text and relevant vocabulary hints for all three cleanup styles. OpenAI handles transcription. If Groq cleanup fails, retry the saved transcript from History.

Choose **Default**, **Clear**, or **Polished** under **Settings → Models → Cleanup style**. The saved choice applies when each new recording starts.

Recordings use mono audio at a requested 32 kbps to reduce upload size. Enabled vocabulary terms are loaded before transcription, the API client is reused until the key changes, and the cleanup instructions remove repetition while retaining the editing and formatting rules. Set `SAYWRIGHT_DEBUG_TIMING=1` when launching the app to log transcription, cleanup, recovery, delivery, and total processing timings without logging audio or transcript contents.

Run a real API comparison with a synthetic spoken fixture:

```bash
OPENAI_API_KEY=your-key npm run benchmark:dictation -- --compare --baseline-ref e693cae --runs 5 --capture
```

Alternatively, use `--settings "/absolute/path/to/settings.json"` to read the saved app key without putting it on the command line. The benchmark never prints the key or changes settings. `--capture` exercises the production recorder in Electron/Chromium with a synthetic audio stream, then measures upload, transcription, and cleanup after recording. It does not request microphone access. Without `--capture`, the WAV fixture is uploaded directly. Fixture generation requires macOS; on other platforms provide `--audio /path/to/speech.wav --duration-ms 12000` (and optionally `--capture`).

The comparison makes paid API calls, loads the previous pipeline from `--baseline-ref` (default: `HEAD`), alternates model order, reports stage durations and medians, and checks that the synthetic fixture retains its uncertainty, version, account identifier, tasks, and question. Both pipelines receive the same audio to isolate their processing behavior. It uses isolated vocabulary storage. It does not measure microphone hardware, clipboard/paste, or production history writes. Network conditions and recording length affect results.

To compare live transcription and Luna Fast through the app's paste flow, build the app and run:

```bash
npm run build:benchmark
npm run benchmark:live -- --audio /absolute/path/to/clip.wav --settings /absolute/path/to/settings.json
```

This makes paid API calls using the supplied excerpt. It replays the audio at normal speed through the app recorder with an isolated profile and tests file transcription with Luna Standard, file transcription with Luna Fast, and live transcription with Luna Fast with noise reduction off and on. Keep the dedicated paste window focused for native delivery. A run counts as a verified paste only when the target receives the expected text in one paste event. Use `--runs 1` for a quick check or `--reference /absolute/path/to/reference.txt` to include word error rate. The default is 10 trials per configuration. The report contains transcripts and timing data and is saved locally.

For live cleanup quality checks across all three styles, run `npm run smoke:cleanup` with `OPENAI_API_KEY`, or pass `-- --settings "/absolute/path/to/settings.json"`. This also makes paid calls. The suite checks technical identifiers, uncertainty, spoken prompt injection, mixed-language details, vocabulary, message composition, and numbered tasks.

With `GROQ_API_KEY` in the benchmark environment, pass `--compare-groq` to either `benchmark:live` or `smoke:cleanup` to compare Groq with Luna Fast. In the Live benchmark, both providers use OpenAI Live transcription and the same supplied audio.

On October 8, 2026, a five-run comparison using a synthetic 12.18-second recording through the production Chromium recorder measured median transcription of **1.23 seconds vs 1.86 seconds**, and total transcription plus cleanup of **3.01 seconds vs 3.49 seconds** (about 14% faster). Estimated cost was **$0.001023 vs about $0.002878** per fixture (about 64% lower). These are small-sample observations, not latency guarantees; they exclude speaking time and delivery. The compressed upload was about 48 KB.

## Vocabulary during speech recognition

Enabled canonical terms are sent to speech recognition as well as cleanup. GPT-Transcribe receives up to 40 unique terms within a 1,800-byte budget as keyword hints. Other supported speech models receive a short spelling prompt capped at 200 UTF-8 bytes, below Whisper’s 224-token limit. Invalid multiline/angle-bracket terms and terms over 120 characters are skipped; aliases and context notes remain cleanup-only. With no usable terms, the transcription request has no hints. Terms retain vocabulary order when the budget is full.

Recognition hints can improve unusual names, but can also bias recognition; they do not guarantee a match. The separate cleanup step still fixes grammar and uses aliases/context. Vocabulary terms are sent to OpenAI with the audio, including enabled terms that may not occur in that recording.

Run an isolated real API comparison:

```bash
npm run benchmark:vocabulary -- --settings "/absolute/path/to/settings.json" --runs 3 --output /path/to/results.json
```

This makes paid calls using synthetic macOS speech, two terminology fixtures, and an ordinary-speech control. Both variants use identical models, audio, and cleanup vocabulary; only recognition hints change. It alternates order, measures transcription/total latency, checks expected term spellings and key phrases, and reports unspoken vocabulary insertions. It uses isolated vocabulary storage and does not record your microphone, read personal history, or alter settings. The small English fixture set cannot establish real-world accent, noise, multilingual accuracy, or production capture performance. Use the JSON report to inspect both raw and cleaned text.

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
- The OpenAI key is stored in local settings JSON. The Groq key uses OS-backed encryption.
- Linux is out of scope.
- Pricing estimates are local estimates and need review whenever model pricing changes.
