# UI Redesign Plan: Native macOS Direction

Status: ready for implementation. Written 2026-12-03 for an implementing agent.

## Goal

Make Saywright look and feel like a modern native Mac utility, in the family of Raycast, CleanShot X, Granola and macOS System Settings, instead of the current printed "paper and ink" editorial look. Windows should get an equivalent treatment (Mica material) without separate layouts.

Keep the product calm and quiet. This is a utility the user opens briefly; the recording overlay is the main surface. Do not turn it into a SaaS dashboard (no gradient hero cards, no "big number + tiny label + gradient accent" stat tiles, no fade-up animation on every section).

### References to study before starting

- macOS System Settings: grouped inset rows, sidebar with icons, section headers.
- [Raycast](https://raycast.com): translucency, keyboard hints, dense but legible rows.
- [CleanShot X](https://cleanshot.com): native-feeling floating overlay.
- [Granola](https://granola.ai): calm typography for long text output.
- [VoiceInk](https://github.com/Beingpax/VoiceInk) (open source, SwiftUI): a direct competitor's native layout.
- [Wispr Flow](https://wisprflow.ai) and [Superwhisper](https://superwhisper.com): competitor home screens and history lists.

### Optional design skill

[Atelier](https://github.com/Caiollaz/atelier) (refine mode) or [Oil UI](https://github.com/oil-oil/oil-ui) can be used for screenshot-based review passes. Do not use Impeccable; the user does not like it.

## Current state (what you are changing)

- Electron + React 19 + Vite (`electron-vite`), Zustand store, plain CSS files per component (BEM-style class names), no CSS framework. Keep this setup. Do not introduce Tailwind or a component library.
- Main window: `src/main/windows/mainWindow.ts`. Standard frame, no vibrancy, 980×720, min 760×560.
- Shell: `src/renderer/src/app/App.tsx` (grid: `Rail` sidebar, content, `StatusBar` footer). Styles in `src/renderer/src/styles/` (`tokens.css`, `base.css`, `app.css`, `interaction.css`, `ghost-button.css`, `fonts.css`).
- Views: `src/renderer/src/views/{Setup,Dictate,History,Usage,Settings}`. The recording overlay is `views/Overlay` (separate `overlay.html` entry, its own transparent window).
- Typography: PP Neue Montreal (sans) and PP Supply Mono, self-hosted in `src/renderer/public/fonts/`.
- Visual language: warm off-white paper, near-black ink, one red accent (`oklch(58% 0.21 30)`), hairline rules, square corners, uppercase tracked monospace labels via `.mono-micro` and `.ghost-button`, a text-only sidebar with uppercase labels from `router.ts`'s `viewLabel()`.
- No dark mode.
- Pre-existing token bugs: `var(--surface-2)` (`HistoryView.css`) and `var(--ink-4)` (`SegmentedControl.css`) are used but never defined. Define them in the new token set.

## Design decisions

1. **System font.** Use `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif` for the sans stack. Use `ui-monospace, "SF Mono", "Cascadia Mono", Menlo, monospace` for mono. Mono is only for data: timers, shortcuts, costs, dates in tables. Drop PP Neue Montreal and PP Supply Mono from the main app. Keep the font files and `fonts.css` only if the overlay still uses them; otherwise remove the `@font-face` imports, the `public/fonts` files, and the `fonts:download` script reference. Confirm with the user before deleting the font files.
2. **Sentence case everywhere.** No uppercase tracked labels. `.mono-micro` becomes a small secondary text style without `text-transform`. Rewrite all lowercase UI strings to sentence case (the list is below).
3. **Light and dark mode** follow the system through `prefers-color-scheme`. No in-app toggle in this pass.
4. **Accent.** Keep the brand red only for recording and destructive actions. Use a calm system-like blue for primary actions, focus rings, selection and active segmented options. Electron exposes the user's macOS accent color via `systemPreferences.getAccentColor()`. Using it is optional; a fixed blue is fine for this pass.
5. **Shape.** Rounded corners (6px controls, 10px groups/cards), soft 1px separators, no heavy rules. Surfaces are distinguished by fill, not borders.
6. **Icons.** Add `lucide-react` (MIT, tree-shaken). Use 16px icons with 1.75 stroke in the sidebar and on icon buttons. Do not add icons to every row.
7. **Motion.** Keep the existing `prefers-reduced-motion` handling in `base.css`. Remove the slide-up `view-enter` animation on tab switches and use a short opacity fade or nothing. Keep motion for state changes (recording start, result reveal).

## Phase 1: Window chrome (main process)

File: `src/main/windows/mainWindow.ts`.

- macOS (`process.platform === 'darwin'`):
  - `titleBarStyle: 'hiddenInset'`, `trafficLightPosition: { x: 16, y: 18 }`.
  - `vibrancy: 'sidebar'`, `visualEffectState: 'followWindow'`.
  - `backgroundColor: '#00000000'` so vibrancy shows through the sidebar.
- Windows (`win32`):
  - `backgroundMaterial: 'mica'`, `titleBarStyle: 'hidden'`, `titleBarOverlay: { color: '#00000000', symbolColor: <match theme>, height: 40 }`.
  - Update `symbolColor` on `nativeTheme.on('updated')` for light and dark.
- Bump the default size to 1040×720 and keep the minimum at 760×560.
- Expose the platform to CSS. In `src/renderer/src/main.tsx`, set `document.documentElement.dataset.platform = window.saywright.platform` (already exposed by the preload) so CSS can scope `[data-platform="darwin"]` and `[data-platform="win32"]`.

Acceptance: on macOS the traffic lights sit inside the sidebar, and the sidebar shows desktop translucency. On Windows the Mica background is visible and the caption buttons render over the content area. The window stays draggable (see Phase 3).

## Phase 2: Design tokens and base styles

File: `src/renderer/src/styles/tokens.css`. Replace it with semantic tokens. Keep the old names as aliases for the first pass so the per-view CSS keeps working, then remove them once every view is migrated (Phase 6).

Suggested token set (tune values against screenshots):

```css
:root {
  color-scheme: light dark;

  /* surfaces */
  --bg-window: #f5f5f7;          /* content area */
  --bg-sidebar: transparent;     /* vibrancy shows through on macOS */
  --bg-elevated: #ffffff;        /* grouped rows, cards, inputs */
  --bg-hover: rgb(0 0 0 / 0.04);
  --bg-selected: rgb(0 0 0 / 0.07);
  --separator: rgb(0 0 0 / 0.09);
  --border-control: rgb(0 0 0 / 0.14);

  /* text */
  --text-primary: rgb(0 0 0 / 0.88);
  --text-secondary: rgb(0 0 0 / 0.58);
  --text-tertiary: rgb(0 0 0 / 0.38);
  --text-disabled: rgb(0 0 0 / 0.26);

  /* accents */
  --accent: #0a84ff;
  --accent-soft: rgb(10 132 255 / 0.14);
  --record: #ff453a;
  --record-soft: rgb(255 69 58 / 0.14);
  --success: #30a46c;
  --warning: #f5a524;
  --danger: #e5484d;

  /* shape and depth */
  --radius-control: 6px;
  --radius-group: 10px;
  --radius-pill: 999px;
  --shadow-elevated: 0 1px 2px rgb(0 0 0 / 0.06), 0 0 0 0.5px rgb(0 0 0 / 0.06);

  /* type */
  --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif;
  --font-mono: ui-monospace, "SF Mono", "Cascadia Mono", Menlo, monospace;
  --text-caption: 11px;
  --text-footnote: 12px;
  --text-body: 13px;    /* macOS body size */
  --text-callout: 14px;
  --text-title3: 15px;
  --text-title2: 17px;
  --text-title1: 22px;
  --text-display: 28px;

  /* layout: keep the existing --space-* scale */
  --sidebar-width: 220px;
  --titlebar-height: 52px;
  --statusbar-height: 28px;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg-window: #1e1e20;
    --bg-elevated: #2a2a2d;
    --bg-hover: rgb(255 255 255 / 0.05);
    --bg-selected: rgb(255 255 255 / 0.09);
    --separator: rgb(255 255 255 / 0.08);
    --border-control: rgb(255 255 255 / 0.14);
    --text-primary: rgb(255 255 255 / 0.9);
    --text-secondary: rgb(255 255 255 / 0.6);
    --text-tertiary: rgb(255 255 255 / 0.4);
    --text-disabled: rgb(255 255 255 / 0.26);
    --accent: #0a84ff;
    --shadow-elevated: 0 0 0 0.5px rgb(255 255 255 / 0.08);
  }
}
```

Temporary aliases (remove in Phase 6): `--paper → --bg-window`, `--paper-2 → --bg-elevated`, `--surface-2 → --bg-elevated`, `--ink → --text-primary`, `--ink-2 → --text-secondary`, `--ink-3 → --text-tertiary`, `--ink-4 → --text-disabled`, `--rule → --separator`, `--rule-strong → --border-control`, `--accent-quiet → --accent-soft`, `--state-processing → --warning`, `--state-done → --success`, `--state-error → --danger`. Map the old `--text-*` sizes to the new scale (`--text-3xs → 11px`, `--text-2xs → 12px`, `--text-xs → 12px`, `--text-sm → 13px`, `--text-md → 13px`, `--text-lg → 17px`, `--text-xl → 22px`, `--text-2xl → 28px`).

The `--accent` meaning changes from red to blue. Audit every `var(--accent)` usage (12 of them). Recording-related usages in `RecordControl.css`, `ProcessingTrack.css` and the overlay must switch to `--record`; destructive buttons switch to `--danger`.

`base.css`:
- `body`: `font-size: var(--text-body)`, `line-height: 1.4`, `background: var(--bg-window)` (on macOS the html background must be transparent; see Phase 3), `color: var(--text-primary)`, `-webkit-font-smoothing: antialiased`, `user-select: none` on chrome, with `user-select: text` re-enabled on `.selectable`, textareas, inputs and the result text.
- Replace the global `:focus { outline: none }` with `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }` and rounded outlines. Remove the hairline focus overrides in `interaction.css`. The current setup hides focus for keyboard users, which is an accessibility regression.
- `cursor: default` on buttons. Native Mac apps do not show the pointer hand on controls; keep `pointer` only for links.

`app.css`:
- `.mono-micro` becomes `font-family: var(--font-sans); font-size: var(--text-footnote); color: var(--text-secondary);` with no `text-transform` or letter-spacing. Consider renaming it to `.text-footnote` in Phase 6.
- `.mono` keeps the monospace font but uses `font-variant-numeric: tabular-nums` and no letter-spacing.
- Remove the `.hairline-input` underline style and replace it with the shared `.field` input (Phase 4).

Acceptance: the app renders correctly in light and dark mode with no hard-coded colors left in shell CSS, and `npm run typecheck` and `npm run build` pass.

## Phase 3: App shell (sidebar, title area, status bar)

### Layout (`app.css`, `App.tsx`)

- Grid: `grid-template-columns: var(--sidebar-width) minmax(0, 1fr)`. The sidebar spans the full height, including under the traffic lights.
- The content column gets its own title bar row (`--titlebar-height`) showing the current view title (`h1`, `--text-title2`, weight 600). This becomes the drag region: `-webkit-app-region: drag`. Every interactive element inside it needs `-webkit-app-region: no-drag`.
- On macOS, `html, body` get a transparent background, the sidebar is transparent (vibrancy), and the content column paints `--bg-window` with a 0.5px left separator.
- Move each view's existing `<h1>` (`SetupView`, `UsageView`, `SettingsView`) into this shared title bar, or keep it in the view but restyle it to match. Prefer a shared `ViewHeader` component (`title`, optional `accessory` slot for things like the Settings "saved" label or the Setup status badge).

### Sidebar (`Rail.tsx`, `Rail.css`; consider renaming to `Sidebar`)

- Top padding of 52px on macOS so items clear the traffic lights; that strip is a drag region.
- Small app wordmark or nothing. Native sidebars usually have no brand; if one is kept, use the app icon at 20px plus "Saywright" at `--text-callout` weight 600.
- Items: 28px tall rows, 8px horizontal padding, `--radius-control`, a 16px lucide icon plus a sentence-case label at `--text-body`.
  - Setup → `ShieldCheck` (or `ListChecks`)
  - Dictate → `Mic`
  - History → `History` (or `Clock`)
  - Usage → `ChartNoAxesColumn` (or `Gauge`)
  - Settings → `Settings`
- Active item: `background: var(--bg-selected)`, primary text color, icon in `--accent`. Hover: `--bg-hover`. No left-padding shift animation.
- Order: put Dictate first and Setup last (or move Setup into a footer item that shows a warning dot when `healthSummary.requiredReady` is false). Update `APP_VIEWS` in `router.ts`. Check that the default `activeView` in `appStore.ts` still routes first-run users to Setup when setup is incomplete.
- `viewLabel()` returns sentence case: `Setup`, `Dictate`, `History`, `Usage`, `Settings`.
- Sidebar footer: a compact status block replacing the right-hand part of the status bar. It shows the dictation shortcut as keycaps (see the Keycap component in Phase 4), and the monthly spend as a footnote, for example "$0.42 this month".
- Keyboard: ⌘1 to ⌘5 switch views (register in the renderer with a `keydown` listener; do not use global shortcuts).

### Status bar (`StatusBar.tsx`, `StatusBar.css`)

Pick one of the two options below; the first is preferred.
1. Remove the status bar. Show recorder state in the Dictate view and the sidebar footer (a small red dot plus "Recording 0:12" while recording). This matches native apps, which rarely have footers.
2. Keep it at 28px with sentence-case text, no "·" prefixes, and a colored state dot.

Acceptance: the window drags from the title area and the sidebar top, the traffic lights do not overlap content, the sidebar is translucent on macOS, and there is a visible focus ring when tabbing through sidebar items.

## Phase 4: Shared controls

Create small components under `src/renderer/src/components/` (one folder each, matching the `SegmentedControl` pattern: `Component.tsx` + `Component.css`).

1. **Button** (replaces `.ghost-button` and `ghost-button.css`). Variants:
   - `primary`: accent fill, white text.
   - `secondary` (default): `--bg-elevated` fill, `--border-control` 0.5px border, `--shadow-elevated`.
   - `plain`: no fill, accent text (for inline actions such as "Copy").
   - `destructive`: like secondary, with `--danger` text.
   - Sizes: `regular` (28px tall, `--text-body`, 12px horizontal padding), `small` (22px, `--text-footnote`).
   - Optional leading icon. A pressed state using `:active { filter: brightness(0.95) }`. Disabled at 0.45 opacity.
   - Migrate every `className="ghost-button..."` usage (Settings, GroqKeySettings, Setup, RecoveryRow, HistoryRow, RecordControl, ResultCanvas). `ghost-button--accent` maps to `primary` for constructive actions (Save key, Add term, Import) and to `destructive` for Delete/Remove.
2. **IconButton**: 24px square, `plain` styling, `aria-label` required, used for row actions (copy, delete) in History.
3. **SegmentedControl** (restyle the existing one): a single rounded track (`--bg-hover` fill, 2px inner padding), with the active option as a raised pill (`--bg-elevated`, `--shadow-elevated`). Remove `mono-micro` from options. Height 24px.
4. **Field** (text input, select and textarea): 28px tall (textarea auto), `--radius-control`, `--bg-elevated`, 0.5px `--border-control`, focus ring of `0 0 0 3px var(--accent-soft)` plus an accent border. Replace `.settings-input`, `.hairline-input` and `.field-input`. Keep the select chevron SVG but make its color follow `currentColor`, or use a lucide `ChevronsUpDown` overlay.
5. **Switch**: replace checkbox rows (`.settings-row--check`) with a macOS-style toggle (a 26×15 track that turns accent-filled when on). Keep a real `<input type="checkbox" role="switch">` underneath for accessibility.
6. **Group / Row** (the System Settings pattern): `<Group title? footer?>` renders an inset rounded container (`--bg-elevated`, `--radius-group`, `--shadow-elevated`). `<Row label description? control>` puts the label on the left and the control right-aligned, with 0.5px separators between rows inset by 12px. Section titles above groups use `--text-callout` weight 600, sentence case. This replaces `.settings-group`, `.settings-row`, `.setup-summary` and the bordered boxes in Usage.
7. **Keycap**: renders a shortcut such as `⌥ Space` as small rounded key chips (`--font-sans`, `--text-caption`, `--bg-elevated`, 0.5px border). Reuse `formatShortcutForDisplay` from `utils/shortcutDisplay.ts` and split on its separator.
8. **Badge**: a small rounded status label (`ready`, `needs attention`, `unavailable`, cleanup style in History). Tinted background from the state color at about 14% opacity, text in the state color, sentence case.
9. **EmptyState**: icon, a one-line title and an optional secondary line, centered in the view. Replaces the giant `speak.` / `nothing yet.` text.

Acceptance: no remaining usages of `.ghost-button`, `.mono-micro` as uppercase, `.hairline-input` or `.settings-input` (check with `rg`). Every control has hover, active, focus-visible and disabled states in both themes.

## Phase 5: Views

### Dictate (`views/Dictate`)

This is the home screen and the biggest visual win.

- Layout: one centered column (max-width 640px) instead of the current two-column grid.
- Hero record control: an 88px circular button. Idle shows `--record` fill with a white `Mic` icon. Recording shows a `Square` (stop) icon, and a soft outer ring that scales with the mic level, if the level is available in the store (see `micLevelMonitor.ts` and the overlay's `--voice-level`). Processing shows a spinner ring in `--accent` and disables the button.
- Below the button: a large tabular timer while recording (`--text-display`, `--font-mono`), otherwise the hint "Press ⌥ Space or click to start" with Keycap components.
- Replace the `dl` of `shortcut / return / last` with a single quiet footnote line: "Copies to clipboard · Last recording 0:14". Use "Pastes automatically" when `returnBehavior === 'autoPaste'`.
- Cancel while recording becomes a `secondary` small button under the timer, labeled "Cancel".
- Processing (`ProcessingTrack`): replace the 1px walking line with a compact two-step indicator ("Transcribing" → "Cleaning up" → "Ready"), using the phase classes from `processingPresentation.ts`. A small spinner on the active step, a check on completed ones, and the label in sentence case. Update the strings in `processingPresentation.ts` (`trackLabel`, `statusHint`) to sentence case.
- Result (`ResultCanvas`): an elevated card (`Group` styling) with header "Cleaned text" on the left and a `plain` "Copy" button with a `Copy` icon on the right. After copying, the button shows "Copied" with a `Check` icon for 1.5s. Body text uses `--text-callout`, line-height 1.6, `user-select: text`, max 65ch. Keep the existing line reveal animation (it reacts to the user's action).
- Idle with no result: `EmptyState` with the `Mic` icon, "Ready when you are", and the shortcut keycaps.
- Status messages (`record-control__message`): show errors as an inline banner (`--danger` tint, `CircleAlert` icon) and neutral messages as footnote text.

### History (`views/History`)

- Toolbar: a search field with a `Search` icon inside (Field component, rounded, placeholder "Search history"), with the count "12 of 200" as a footnote on the right.
- Group entries by day using sticky section headers: "Today", "Yesterday", then a short date. Grouping is a pure render-time transform of the existing `filtered` list.
- Row: preview text (2-line clamp, `--text-body`) as the main element, then a meta line of time, a cleanup style Badge, and the cost as footnote. Row actions (Copy, Delete as IconButtons) appear on hover and on `:focus-within`; they must stay visible on keyboard focus, which the current version misses. Expanding a row keeps the current behavior.
- Recovery section: a `warning`-tinted Group at the top titled "Failed recordings (n)" with Retry, Copy raw text and Delete buttons per row. It currently uses undefined `--surface-2`.
- Empty state: `EmptyState` with the `History` icon and "No dictations yet". The "No results" state appears when a search has no matches.
- Footer hint: "Keeping up to 200 entries · Change in Settings" with Settings as a link that switches the view.

### Usage (`views/Usage`)

- Stats: a 4-column row of quiet stat items inside one Group (label as footnote, value at `--text-title1` weight 600, detail as footnote). No colored tiles.
- Budget: a Group with a horizontal progress bar (6px, rounded, `--accent` fill, changing to `--warning` above 80% and `--danger` above 100%), with "$x of $y" and "$z remaining".
- Recent usage: a table-like list inside a Group, with tabular numerals for cost and duration columns, right-aligned.
- The header note "Estimated locally, in USD" becomes the title bar accessory.

### Settings (`views/Settings`)

- Convert every section to the Group/Row pattern with section titles (for example: General, Shortcut, Transcription, Cleanup, Groq, Vocabulary, History and privacy). Keep the order and grouping of the existing sections; only change the presentation.
- Checkboxes become Switches. Selects and inputs become Fields, right-aligned in rows where the control is compact, and stacked under the label for textareas and API keys.
- The API key fields get a `secure` look: a password input, a "Show" toggle IconButton (`Eye` / `EyeOff`), and the Test and Remove buttons. Keep the logic in `GroqKeySettings.tsx` unchanged.
- `ShortcutRecorder`: a Field-like box that shows Keycaps; the recording state shows "Press keys…" with an accent ring.
- Vocabulary: the current 5-column grid is too dense. Render each term as a row showing the term and its "heard as" variants. Clicking a row expands an inline editor (context textarea, enabled Switch, Delete). The toolbar has "Add term" (primary), "Copy prompt", and Import / Export moved into a `…` menu or a secondary row.
- The "Saved" indicator in the title bar accessory shows a `Check` icon plus "Saved" in footnote color and fades out after 2s.

### Setup (`views/Setup`)

- Header accessory: an overall status Badge.
- Summary: one Group with an icon (`CircleCheck` in `--success` or `CircleAlert` in `--warning`), "Core dictation is ready." or "Finish setup to start dictating.", and the message underneath.
- Checks: one Group, one Row per check. Each row has a leading status icon (check, warning or minus), the title and description, and trailing action Buttons (`secondary`, small). Status text becomes a Badge instead of uppercase mono text.
- Keep the actions and `runAction` logic unchanged.

### Recording overlay (`views/Overlay`)

It already has its own dark glass look. Only align it:
- Replace `PP Neue Montreal` with the system font stack (it imports `fonts.css` and `tokens.css` directly).
- Make sure the token rename does not break it (it reads `--font-sans` from `tokens.css`).
- Optional: on macOS, give the overlay window `vibrancy: 'hud'` with a rounded mask so the pill becomes truly frosted. Only do this if it does not regress the transparent click-through behavior; otherwise leave it as is.

## Phase 6: Cleanup

- Remove the temporary token aliases and migrate any remaining old token names (`rg "var\(--(paper|ink|rule|state-|accent-quiet|surface-2)"` should return nothing).
- Delete `ghost-button.css`, `.hairline-input`, the old `.field-input` and `.field-toolbar` rules, and any unused CSS (check each `.css` class with `rg` against the `.tsx` files).
- Rename `Rail` to `Sidebar` if not already done.
- If the PP fonts are no longer used anywhere, remove `fonts.css`, the font files, and the `fonts:download` script, after confirming with the user.
- Update `README.md`'s feature description only if it mentions UI details that changed.
- Add a dated entry to `docs/decision-log.md`: "Adopt native macOS visual language (system font, vibrancy, light/dark, grouped settings)", with the reason.

## UI copy changes (sentence case)

| Location | Current | New |
| --- | --- | --- |
| `router.ts` `viewLabel` | SETUP, DICTATE, … | Setup, Dictate, History, Usage, Settings |
| `ResultCanvas.tsx` | speak. / cleaned / copy | Ready when you are / Cleaned text / Copy |
| `RecordControl.tsx` | shortcut / return / last / cancel | (replaced by footnote line) / Cancel |
| `StatusBar.tsx` | · idle, · recording, … | Idle, Recording 0:12, Processing, Done, Error |
| `HistoryView.tsx` | search / n recordings / retaining up to … | Search history / Failed recordings (n) / Keeping up to n entries |
| `HistoryRow.tsx` | copy / usage unavailable | Copy / Cost unavailable |
| `UsageView.tsx` | estimated locally · usd / monthly budget / recent usage / nothing yet. | Estimated locally, in USD / Monthly budget / Recent usage / No usage yet |
| `SettingsView.tsx` | no vocabulary terms yet | No vocabulary terms yet |
| `processingPresentation.ts` | track labels and status hints | sentence case versions |

Search for every remaining lowercase string inside JSX after the migration: `rg ">[a-z][a-z ]+<" src/renderer/src`.

## Constraints

- Do not change behavior, IPC, store shape, or main-process logic beyond the window options in Phase 1. This is a presentation-only change.
- Do not add a CSS framework or component library. `lucide-react` is the only new dependency.
- Keep components small and in the existing folder/BEM conventions. Match the existing code style: no comments that narrate the code.
- Accessibility: every icon-only button has an `aria-label`; text contrast is at least 4.5:1 in both themes; focus is visible; `prefers-reduced-motion` is respected.
- Windows must not break: test that the layout works without vibrancy (solid `--bg-window` sidebar fallback when `[data-platform="win32"]` and Mica is unavailable).

## Verification

Run after each phase:

```bash
npm run typecheck
npm run build
```

Then `npm run dev`, and check the following in both light and dark mode (switch in System Settings → Appearance):

1. Each of the five views at the default size and at the 760×560 minimum. Nothing clips, overlaps the traffic lights, or scrolls horizontally.
2. Full dictation flow: idle → recording (timer, cancel) → processing steps → result card → copy feedback. Also check the error banner by recording without an API key.
3. Keyboard only: Tab through the sidebar, every control in Settings and History row actions; check that ⌘1 to ⌘5 switch views.
4. The window drags from the title area and sidebar top; double-clicking the title area zooms the window on macOS.
5. The recording overlay still appears, animates and responds to Stop and Cancel.
6. Take before and after screenshots of every view and share them with the user.

`npm run test:pipeline` should still pass, since no pipeline code changes. Do not run `smoke:vocabulary` (it calls the OpenAI API).

## Suggested commit sequence

1. Window chrome and platform data attribute.
2. Tokens, base styles and dark mode (with aliases).
3. Shell: sidebar, title bar, status bar.
4. Shared controls (Button, IconButton, SegmentedControl, Field, Switch, Group/Row, Keycap, Badge, EmptyState).
5. Dictate view.
6. History view.
7. Settings view.
8. Usage and Setup views.
9. Overlay font alignment.
10. Cleanup, alias removal and the decision-log entry.
