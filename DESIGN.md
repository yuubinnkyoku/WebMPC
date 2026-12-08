# Design decisions (WebMPC)

Recorded for the `material-design-3` skill. These are the recommended defaults, taken because the task asked to proceed; change a decision here rather than inside component code.

## Audit

- React 19, Vite 6, TypeScript, plain CSS. Zustand for session/UI state, Dexie for durable data, no server dependency.
- One page: project list, 4x4 pad surface, 16-step sequencer, sample/MIDI/sync/settings panels.
- Targets: Chrome desktop, Android Chrome, 390 x 844 minimum viewport, USB MIDI (MPD218).
- Installed app (PWA) that must work offline. No CDN, no network fonts, no remote icon font.
- Authored app, not a public site: host metadata only; no canonical URL, Open Graph or JSON-LD required.

## Decisions

| Area | Decision | Reason |
| --- | --- | --- |
| Color | Baseline `material-tokens.css` (light and dark, system preference), never hex values in components | The task requires the `--md-sys-*` variables from that file; the project has no brand color |
| Components | `@m3e/web` 2.14.1, per-module imports; icons from `@m3e/icons` as SVG | Material component suite that themes from `--md-sys-*`; icons keep working offline |
| Navigation | No nav bar or rail. Two-pane list-detail on desktop, single column below 980 px | Single destination, one screen; a rail with one item would be noise |
| Typography | M3 type scale; Roboto first, platform sans fallback | Offline-first; Android ships Roboto, Windows falls back to Segoe UI |
| Shape | M3 shape scale: 12 px cards, 4 px chips/cells, 28 px dialogs | From `--md-sys-shape-corner-*` |
| Motion | M3 durations/easings plus `prefers-reduced-motion` for app-owned transitions | From `--md-sys-motion-*` |
| Structure | Tokens in `src/styles/material-tokens.css`, app layout in `src/styles/app.css`, m3e wrappers in `src/m3e`, panels in `src/components` | Skill architecture: tokens global, components own their behaviour, pages compose |

## Intentional deviations

- Pad keys and sequencer step cells stay native `<button>` elements. m3e has no data-grid primitive; the page renders 16 pads and up to 256 steps, both need multi-line labels and a transient "hit" state. They use the same tokens, state layers, focus rings, and 48 px step targets.
- Step cells are 48 x 48 with a 4 px gap; the matrix scrolls horizontally inside its card. The document itself never overflows.
- No Google Fonts or Material Symbols font request, because the app is offline-first; icons are bundled SVG modules.
- No dynamic color (`m3e-theme color`): the palette comes from the token file only.
- The sample picker is a native `<select>` inside `m3e-form-field`, because `m3e-select` 2.14.1 renders an empty shadow root and its `value` accessor is shadowed by a class field. The form field, label, and suffix icon still provide the Material visual.
- The delete confirmation is an `m3e-dialog` rendered beside the project card, not inside it: a card places its default slot as fallback content inside the `content` slot, so a dialog in that slot never renders.
- The app does not load Roboto or Material Symbols from a CDN. Android uses its built-in Roboto; other platforms fall back to the system sans. Icons are bundled SVG modules.

## Localization (2026-12-08)

| Area | Decision | Reason |
| --- | --- | --- |
| Primary language | Japanese UI, English available, `auto` default follows the browser | The app is used on Japanese Windows and Android Chrome; the dictionary keeps both languages honest |
| Storage | `settings.language` in the existing persisted Zustand slice | No new dependency and no second settings store |
| Messages | `src/i18n/messages.ts`; `en` defines keys, `ja` is a complete typed record | Missing translations fail the build instead of shipping English text |
| Runtime state | `audio.message` and `sync.message` store `{ key, params }` | Language switches re-translate banners already on screen |
| Documents | `document.documentElement.lang` set before first render and on every change | Screen readers, line breaking, and the `html[lang="ja"]` typography rules depend on it |
| Japanese type | Fallback stack in `material-tokens.css`; zero tracking and looser line heights under `html[lang="ja"]` | M3 Latin tracking and line heights are too tight for CJK |
| Wrapping | `line-break: strict` and `word-break: auto-phrase` for Japanese paragraphs | Avoids breaking small kana and particles away from their phrase |

The Japanese stack falls back through `Hiragino Sans`, `Yu Gothic UI`, `Yu Gothic`, `Noto Sans JP`, and `Meiryo`; nothing is fetched from a font CDN, so the offline-first rule still holds. Language option labels stay in their own language (`日本語`, `English`), matching platform settings conventions.

## Delivery bar

- `bun run typecheck`, `bun run lint`, `bun run test`, `bun run build`, `docker compose config`.
- Browser smoke at 390 x 844 and 1280 x 800, light and dark, keyboard walkthrough, no console errors.
- First-load JS is currently about 225 KB gzipped (942 KB minified) with React, Dexie, PocketBase, the used m3e modules, and both message dictionaries. The skill's 200 KB guideline is exceeded. Route splitting is not available in this single-page tool; splitting the optional PocketBase client is the next candidate if the budget must be met.
- Manual checks that automation cannot prove: audible playback, MPD218 note on/off and quantized recording, Android Chrome USB MIDI.

## Accepted warnings (reviewed 2026-12-08)

These are known and deliberate for this single-page tool; revisit them if the page grows.

- Components still call storage/sync services directly, matching the existing container-free structure of this app. Moving that into containers is a separate architectural change.
- One global `src/styles/app.css` (plus tokens) instead of one stylesheet per component. The app has one page, so a page-level stylesheet is the current boundary.
- The step matrix is a labelled `role="group"` with roving tab focus, not a full `role="grid"` with rows and gridcells. The 256 toggle buttons are self-describing via `aria-label` and `aria-pressed`.
- Touch targets are below 48 dp in two places: `m3e-button`, `m3e-icon-button`, and the bank segments render at the M3 small size (40 px), and the one-shot switch is 52 x 32 inside a 48 px row. Both are the component suite's own component heights, spaced by 8 px. Step cells are 48 px since the normalization pass, and form fields keep a 56 px hit area.
- Bundle remains over the 200 KB gzip guideline (226 KB gzip after the snackbar module); splitting the optional PocketBase client is the first candidate.
- The snackbar confirms deletions but offers no Undo and no action; the confirmation dialog is the safety net because each delete is a single IndexedDB transaction.
- Switching the language while an error banner is visible re-translates its title but not its body. Errors are stored as finished strings translated when thrown (`docs/architecture.md`); storing keys for every service error is a separate change.
- The 16 pads are 16 tab stops with no arrow-key model, while the step grid uses roving focus. Matching the two needs a 2D focus controller.
- The Projects rail and the remote project list render every record; neither has pagination or windowing, and the rail is the only entry point to a project.
- No `apple-touch-icon`; the app ships an SVG favicon and the PWA manifest icon. Generated PNG icons would be needed for iOS home-screen installs.
- The "Projects" rail title is a non-heading span (title-medium styling) so the page's only h1 is the project name in the content. The aside is labelled `Projects`; a heading there would put an h2 before the h1 in DOM order.

## Review fixes (2026-12-08)

The end-user review blocked the build on four interaction defects. They are fixed and re-checked in headless Chrome against the production preview.

- **Bank selector state.** `m3e-button-segment` keeps its value as an element property, so comparing `getAttribute("value")` never matched. `SegmentedControl` now reads the property first and the attribute as a fallback, which restores the checked fill and `aria-checked` for A–D.
- **Pad shortcuts with a focused pad.** The keyboard guard treated `BUTTON` as text entry, so focusing any pad disabled every shortcut. Only `INPUT`, `SELECT`, and `TEXTAREA` are ignored now; pad buttons keep the shortcuts working, and the existing text-field suppression test still passes.
- **Transport before audio.** `Play` and `Record` are disabled until the audio engine is ready, and the panel hint says so, instead of raising an off-screen "Something went wrong" callout.
- **MIDI feedback.** `Enable MIDI` switches to a disabled "Requesting MIDI..." label while the permission promise is pending, then becomes "Refresh MIDI" or surfaces an error.
- **Pad hits before audio.** A pad click or shortcut before `Start audio` no longer raises the error callout from off-screen; the pad still selects, and the pads card carries the supporting line "Click Start audio to hear pads and record."

## Normalization pass (2026-12-09)

`/normalize` on the built page: structure, content, and flow unchanged. Findings and the
before/after table are in `reports/material-ui/`.

| Area | Decision | Reason |
| --- | --- | --- |
| Card headers | One `PanelHeader` (title-medium, optional supporting line, actions at the trailing edge) for Pads, Sequence, Sample, MIDI, Sync, Settings, the Audio strip, and the Projects rail (non-heading mode) | The Audio title rendered at title-small (14 px) while every other card used 16 px, so the visual hierarchy disagreed with the h2 structure |
| Card surfaces | Only the project header is `filled`; every other card is `outlined` | Two filled cards competed for the same emphasis; the filled `オーディオを開始` button carries the primary action |
| Project count | Moved from the app-bar pill to the Projects rail header, and hidden while the first load runs | The count belongs to the list it counts; the hand-made pill duplicated `m3e-chip` metrics and read as an inert action |
| Deletions | `m3e-snackbar` (`role="status"`, 6 s, dismissible) confirms project, sample, and sequence deletion | Missing feedback: the row or block simply disappeared. No undo, because the records and blobs are deleted in one transaction; undo would need a retention buffer and is a separate change |
| Step cells | 44 -> 48 px, exception removed | Touch minimum |
| Remote list | Empty-state line after a successful load | The list had no empty state |
| App bar | Keeps its divider at every width | The `border-bottom: 0` override under 560 px left content scrolling under an invisible edge |
| MIDI monitor | Drops its inner border, keeps the surface tint | An outlined card already draws the outer border |

### Round 2 (after the controller and tester reports)

| Area | Decision | Reason |
| --- | --- | --- |
| `すべて停止` | Also stops the sequencer transport and disarms Record | It only stopped voices; the transport kept scheduling and Record stayed armed, so the button looked dead |
| Error callout | Scrolls itself into view when it appears; title and message on separate lines; MIDI permission failures are localized | The alert sat off-screen at the point of action, and showed a raw English `DOMException` |
| Snackbar | `m3e-snackbar` sets its own live region in `connectedCallback`, so the element keeps `role="status"` but is silenced with `ariaLive = "off"`; a persistent visually hidden `role="status"` region in `App` announces each notice; Escape dismisses it | A live region created together with its text is not reliably announced, and the library element would otherwise announce the same message twice |
| Focus after deletion | Project delete -> new-name field, sample delete -> assigned-sample select, sequence clear -> active step cell | Confirming a destructive action removed the focused element and dropped focus to `<body>` |
| Form errors | BPM shows `20〜300 の範囲で入力してください` with `aria-invalid` instead of silently reverting | The form had no error state |
| MIDI emphasis | `MIDI を有効化` is tonal, and `MPD218 を適用` confirms in the snackbar | Three filled primaries competed for the same emphasis, and the preset action had no feedback |
| Import / export | Results go to the snackbar; the inline `準備完了` line is gone | The bare "Ready" line explained nothing, and a successful import had no visible confirmation |
| Dialog titles | `.dialog-title` with `text-wrap: balance` and Japanese phrase breaking | `か？` broke onto its own line at 390 px |
| Japanese accessible names | No space before a particle (`名前を削除`) | A screen reader read `モバイル を削除` |
