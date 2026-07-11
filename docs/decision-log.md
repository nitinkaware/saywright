# Decision Log

This file records product and technical decisions as they become stable. Keep entries short and dated so future changes have context.

## 2026-05-21

### Use Electron For The Desktop App

Decision: Build the app with Electron.

Reason: The app needs a cross-platform desktop UI, system tray/menu bar behavior, settings screens, clipboard access, and global shortcut support for macOS and Windows.

### Target macOS And Windows First

Decision: Support macOS and Windows in the MVP. Do not support Linux in the MVP.

Reason: The current personal-use need is for MacBook and Windows workflows. Removing Linux keeps recording, packaging, shortcut, and permission work narrower.

### Use OpenAI For Transcription And Cleanup

Decision: Use OpenAI APIs for both audio transcription and LLM-based cleanup in the MVP.

Reason: This gives the fastest path to a high-quality personal dictation flow. A local-only transcription engine can be revisited later.

### Keep Saywright Backend-Free

Decision: Do not require a Saywright-controlled backend in the MVP.

Reason: The user should be able to enter their own OpenAI API key and keep app settings, prompts, and optional history on their own machine.

### Be Explicit About OpenAI Data Flow

Decision: The app should clearly explain that audio and transcript text are sent to OpenAI during transcription and cleanup.

Reason: The app can be local-first without being fully offline. The privacy language should be accurate and not imply that transcription happens entirely on-device.

### Save API Key Plainly During Prototype Only

Decision: For the early personal prototype, save the OpenAI API key in the local app settings JSON file.

Reason: This makes repeated local testing faster. This is not the final security model; production-ready storage should move the key to macOS Keychain and Windows Credential Manager.

### Keep The Main Window Alive Behind Tray Controls

Decision: Closing the main Saywright window hides it instead of quitting while tray/menu bar mode is active.

Reason: The current recorder runs in the main renderer process. Keeping that window alive allows the global shortcut and tray start/stop action to continue working. The tray menu has an explicit Quit Saywright action for fully closing the app.

### Use A Dictation Cleanup Prompt Tuned For Technical Prose

Decision: The default cleanup prompt should use a prioritized, generic instruction set with dictation-only scope, prompt-injection resistance (spoken questions and meta phrases are content, not commands), a structure decision tree, indented numbered lists for enumerated content, and faithful technical preservation without product-specific examples.

Reason: Real dictation includes QA questions, status updates, and technical terms. The cleanup step must format faithfully without acting like a chat assistant or following adversarial text in the transcript.

### Resolve Clear Spoken Number And Homophone Errors

Decision: The cleanup prompt should resolve obvious speech-to-text homophones and spoken number errors when the context is clear, such as changing "to activation" to "two activations" in count-related report analysis.

Reason: Dictation often produces grammatically valid but semantically wrong phrases. The app should correct these when context is strong, while preserving uncertainty when meaning is genuinely unclear.

### Prefer Faithful Technical Correction Over Broad Rewriting

Decision: The cleanup prompt should preserve concise developer wording, product names, identifiers, and abbreviations instead of rewriting them into more formal generic prose; fix only obvious speech-to-text errors when context is unambiguous.

Reason: Real usage includes APIs, branch IDs, UI labels, and dev shorthand. These should be corrected when transcription is clearly wrong, not guessed or expanded away.

### Use Readable Paragraph Breaks For Long Dictation

Decision: The cleanup prompt should split longer dictated text into natural short paragraphs based on topic shifts, questions, examples, guidance, and new points.

Reason: Five minutes of speech should not become one dense paragraph. The output needs to be easy to scan while staying plain text and avoiding decorative Markdown.

### Use GPT-5.4 Mini As The Default Cleanup Model

Decision: Use `gpt-5.4-mini` as the default cleanup model instead of `gpt-4o-mini` or `gpt-5.5`.

Reason: The cleanup step needs high-quality technical and professional writing correction, but the default should also stay fast and cost-conscious for frequent dictation. OpenAI's current model docs position `gpt-5.4-mini` as a strong mini model for coding and high-volume workloads.

### Separate Short Openers From Message Body

Decision: The cleanup prompt should place short greetings, thanks, and opening phrases on their own line when followed by the actual body text.

Reason: Messages like "Hello there. I am just testing..." read better when the opener is visually separate from the content, especially when dictated in one continuous sentence.

### Add Auto-Paste As An Opt-In Return Behavior

Decision: Keep `Copy only` as the default return behavior and add `Auto-paste` as an opt-in setting for macOS and Windows.

Reason: Auto-paste improves the daily dictation loop by inserting cleaned text into the focused app without submitting it, but clipboard-only remains the safer default while the prototype is being validated. Windows uses clipboard-first `Ctrl+V` simulation and may be blocked by elevated/admin app boundaries.

### Format Status Updates As Separate Item Lines

Decision: The cleanup prompt should format short status/work updates as a plain label followed by separate unnumbered item lines instead of merging all items into one sentence. Steps, Repro, and test-case procedures use indented numbered lists instead.

Reason: Dictated status updates are usually intended to be scanned quickly. Separate lines preserve the user's intended structure without using Markdown bullets. Numbered steps need explicit `1.` / `2.` formatting so they are not confused with unnumbered work-status lines.

### Generate Unsigned Local macOS Builds First

Decision: Use `electron-builder` to produce unsigned Apple Silicon `.app` and `.dmg` artifacts under `release/`.

Reason: This is enough for personal daily testing without needing Apple Developer signing or notarization. Universal builds, Windows installers, and production signing can come later.

### Generate Unsigned Local Windows Builds

Decision: Use `electron-builder` to produce unsigned Windows x64 unpacked and NSIS installer artifacts under `release/`.

Reason: This gives a shareable Windows build for early friend testing while avoiding signing and auto-update complexity. Windows users get the core dictation flow with clipboard copy, opt-in auto-paste, history, usage, setup, and recovery.

### Use A Custom Generated App Icon

Decision: Use a project-owned SVG app icon source and generate platform-specific package icons from it.

Reason: The packaged app should no longer use the default Electron icon. Keeping the SVG and generation scripts in the repo makes future icon tweaks reproducible across macOS and Windows.

### Keep Cleanup Instructions Internal

Decision: The cleanup instructions are internal app behavior and should not be shown or edited in the MVP settings screen.

Reason: The cleanup prompt is part of Saywright's product quality. End users should configure practical settings like API key, models, shortcut, and return behavior without seeing the full prompt recipe.

### Use SQLite For Cleaned-Text History

Decision: Store local history in `saywright.db` using Electron's bundled `node:sqlite`, with code-based startup migrations and a default retention limit of 50 entries capped at 300.

Reason: SQLite gives Saywright a durable local history without introducing a Saywright backend or a native SQLite npm dependency. Storing only cleaned text keeps the history useful while avoiding persistence of raw transcripts.

## 2026-05-27

### Use Registry-Backed Model Selection

Decision: Replace free-text model fields with dropdowns backed by a local model and pricing registry.

Reason: Cost estimates depend on known pricing. Restricting selection to supported model IDs prevents unsupported user-entered model names from silently producing misleading usage totals.

### Track Estimated Local Usage And Monthly Budget

Decision: Track estimated per-dictation cost locally using audio duration, cleanup token usage, and local model pricing. Add a warn-only monthly budget.

Reason: Saywright makes frequent API calls during daily use. Local estimates give the user cost visibility without adding OpenAI billing API dependencies or extra network calls in the dictation path. Budget warnings should inform, not block, recording.

### Keep Usage Analytics Separate From History CRUD

Decision: Keep SQLite in one database, but separate history CRUD from usage aggregation/query logic.

Reason: History entries and usage analytics share stored rows but have different responsibilities. Separate modules reduce coupling and avoid row-mapping drift as usage features grow.

### Add Setup And Health Check As A First-Class Tab

Decision: Add a `SETUP` rail tab for API key, microphone, shortcut, auto-paste, storage, and budget health. Route first launch to Setup when onboarding is incomplete or the API key is missing.

Reason: Saywright depends on OS permissions and user configuration. A visible health surface makes installation/debugging explicit without blocking normal usage once core setup is complete.

### Keep Health Checks Lightweight By Default

Decision: Baseline health checks stay local. The OpenAI API key is only tested when the user clicks `Test key`.

Reason: Opening Setup should not create network traffic or cost. Active tests should be intentional user actions.

### Preserve Failed Dictation Audio For Retry

Decision: Save a temporary recovery copy of each recording in parallel with the normal in-memory OpenAI flow. Delete the audio after successful history save, but keep failed runs retryable for 14 days.

Reason: The user should not have to repeat a long dictation because transcription, cleanup, delivery, or local persistence failed. Recovery should protect the expensive human input without adding noticeable latency to the happy path.

### Retry Cleanup Failures From Saved Raw Transcript

Decision: If transcription succeeds and cleanup fails, store the raw transcript with the recovery run and retry cleanup only.

Reason: This avoids sending the same audio to transcription again, making retry faster and cheaper. The raw transcript is only exposed through the failed recovery row's `copy raw` action, not normal completed history.

### Recovery Retry Uses Copy-Only Delivery

Decision: Retries from the History recovery section always use copy-only delivery, even when the original dictation used auto-paste.

Reason: A delayed retry should not paste into whatever app is focused later. Clipboard copy keeps retry predictable and avoids surprising inserts.

## 2026-06-09

### Add Intent-Preserving Clarity Pass To Default Cleanup Prompt

Decision: Extend the default cleanup prompt with an explicit clarity layer that untangles rambling speech, resolves obvious vague references, and removes pure repetition—while forbidding invented causes, upgraded certainty, or added substance.

Reason: Mechanical cleanup alone leaves some dictation hard to follow when the raw transcript is repetitive or pronoun-heavy. A controlled clarity pass improves readability without turning the cleanup step into a rewrite assistant.
