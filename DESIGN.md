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

## Objective-evaluation round (2026-12-09)

Three independent evaluators (Material conformance, first-time-user usability, accessibility and
keyboard) reviewed the built page at 1280x900 and 390x844 in both themes. Reports are outside the
repository under `C:/msys64/tmp/eval-*`. Two findings were rejected on measurement; the rest drove
the changes below.

| Area | Decision | Reason |
| --- | --- | --- |
| Token contract | `material-tokens.css` now ends with an alias block mapping the published names (`-size`, `short1`, `corner-none`, `space100`) to the names `@m3e/web` resolves (`-font-size`, `short-1`, `corner-value-*`, `space-100`), plus the missing directional corner roles | The library silently fell back to its own defaults for every type role, so component text ignored this file. One edit now changes both |
| Step matrix width | The Sequence card is a full-width sibling of the workspace instead of living inside the stage column | At 1280 the stage is 462 px, so only 7 of 16 columns were visible. A 16-column matrix needs the full content width; all 16 now fit at 128 px label gutter and 43 px cells |
| Step matrix on phones | Below 640 px the grid keeps 48 px cells and scrolls, with a thin scrollbar and a right-edge fade | 16 columns cannot be both visible and tappable at 390 px. The fade and scrollbar make the hidden steps discoverable; the document itself still never overflows |
| Step grid semantics | `role="grid"` with `row`/`columnheader`/`rowheader`/`gridcell` and `aria-rowcount`/`aria-colcount` | It was a flat group of 256 buttons with no row or column relationships |
| Beat grouping | Downbeat columns carry a 2 px leading rule | 16 uniform cells read as one undifferentiated row instead of four beats |
| Playhead | The current column switches to the tertiary role (wash on empty cells, solid on filled ones) | The previous 2 px outline was invisible against filled steps |
| Record state | Arming Record switches the label to `録音中` and moves the button to the error-container role | Arming was indistinguishable from idle: same label, same surface |
| Pad before audio | A pad hit before the engine starts shows the `audioNeeded` notice | It selected the pad and returned silently; the only explanation was a line under the grid |
| Result messages | Sample import raises `sampleImported`; each notice carries an id used as the live region's key | Import was completely silent, and a second notice within 6 s was never re-announced |
| Slider handle | `--m3e-slider-thumb-width` set to 16 px, pressed 12 px | The handle defaulted to a 4 px bar that read as a dead track end |
| MIDI status | The card reports a denied request instead of claiming support | The status line contradicted the error directly below it |
| Create | One in-flight guard; the button disables while the write runs | Enter and the button could both fire, creating duplicate projects |
| BPM field | An unparseable draft restores the stored value and keeps the error state | The number input emptied itself with no explanation |

Rejected after measurement: "no focus ring on any `@m3e` control" (the ring is drawn inside the
shadow root and is visible on every control), and "playhead invisible" (the round-3 tester had
already withdrawn it; the outline was present, just hard to see against filled cells).

### Round 2 (verification of the objective-evaluation fixes)

| Area | Decision | Reason |
| --- | --- | --- |
| Step cell state | `gridcell` cells use `aria-selected` plus a "set" suffix in the accessible name, not `aria-pressed` | `gridcell` does not support `aria-pressed`; Chrome dropped it, so all 256 steps had lost their on/off state |
| Playhead | Tint raised to 55% tertiary (3:1 against an empty cell) and marked with `aria-current` | The 22% wash measured 1.36:1 and was invisible to assistive tech |
| Project create | Repeats on the same unchanged name are ignored, not only concurrent ones | The in-flight guard alone still let a held Enter or repeated presses create identical projects |
| Workspace order | Pads, then the full-width matrix, then the property cards in two columns | 16 tappable columns need about 930 px. Placing the matrix in the 578 px stage column shows 10 of 16; the full-width row shows all 16 and keeps the matrix at tab stop 29, right after the pads |
| Pad grid | Capped at 640 px | Square pads in a full-width row became oversized blocks |

### Round 3 (convergence)

All three evaluators returned PASS. Remaining fixes from their reports:

| Area | Decision | Reason |
| --- | --- | --- |
| Error callout | Pinned under the app bar (`position: fixed`), and the scroll-into-view call removed | The banner sat at the top of the flow, so an error raised from the MIDI or import control scrolled the user away from the control that failed |
| Project row | Name and date each ellipsize on their own line; the create guard announces `snackbar.projectExists` | The date competed with the name for width, wrapping Japanese titles one character per line |
| Rail width | 272-320 px | The row needs room for a name, a date, and two icons |
| Step cells | Fluid width with a 44 px floor; the grid scrolls below about 1300 px | 48 px fixed columns clipped the 16th step between 1100 and 1300 px with no cue |
| Pad surface | On viewports under 820 px tall the pad grid caps its height and scrolls, with a bottom fade | Pads pushed the sequencer entirely below the fold on a 1366x768 laptop |

Rejected after measurement: "disabled buttons at 2.27:1" (that is MD3's 38% disabled
on-surface, which WCAG exempts), and "project name wraps per character" (the round-3
usability run reproduced it 0 times in 27 runs after the row fix).

### Round 4 (keyboard/AT, touch and performance/PWA evaluators)

| Area | Decision | Reason |
| --- | --- | --- |
| Pad surface keyboard model | One tab stop (the selected pad); arrows move by one cell or row, Home/End jump to the row edges, ctrl+Home/End to the grid edges; Space/Enter play; `aria-current` marks the selected pad | The surface cost 16 Tab presses to cross and had no arrow model, while the step matrix already had one. `aria-pressed` described a toggle the pads are not |
| Pad shortcuts in dialogs | The window key handler returns while `m3e-dialog[open]` exists | `q`/`a`/`z` flashed and, with audio running, played pads behind a delete confirmation |
| Project create result | `snackbar.projectCreated` reuses the polite live region | Creating a project changed only a visible count and announced nothing |
| Error banner | `position: sticky` in flow under the app bar instead of `fixed` | The fixed banner covered the new-project field and the 作成 button at 390 px, and the field that failed at 1280 px |
| Repeated error | `errorId` bumps per failure and keys the alert | A second identical failure mutated nothing, so it was never re-announced |
| Stale error text | The message carries `lang` from the locale it was raised in | Service exceptions are thrown as translated strings and cannot re-render on a language switch; tagging them keeps pronunciation correct |
| Step matrix first column | Row labels and the corner are `position: sticky; left: 0` | Scrolling to step 16 left the pad names 500 px off-screen, so steps lost their row identity |
| Step matrix fade | `data-overflow` / `data-at-end` from a scroll and resize observer | The viewport-breakpoint mask dimmed a fully visible last column at 1280 px and still dimmed step 16 at maximum scroll |
| Pad text at 200 % | Two-line clamp plus `overflow: hidden`; `m3e-button` capped at 100 % | Enlarged Japanese names painted over the next row and three buttons widened the document to 352 px at 320 px |
| Pad surface width | 760 px cap, centred; 600 px under 820 px viewport height | The 640 px grid left a 272 px dead band inside a 912 px card; the nested scroller it had before sliced a pad row in half, so short screens now shrink the pads and let the page scroll |
| PWA icons | 192/512 PNG, a full-bleed maskable 512, and a 180 px apple-touch-icon generated from `favicon.svg` | The manifest shipped one SVG parsed as 0x0, and `/apple-touch-icon.png` returned the SPA HTML |
| Storage durability | `navigator.storage.persist()` after the first project write, import, or restore | IndexedDB is the only copy of a project; nothing asked the browser to keep it |
| nginx | gzip on for the text bundle, immutable caching for `/assets/`, `no-cache` for `index.html` | The container served 1.0 MB uncompressed and gave hashed assets no cache lifetime |
| Select fields | The component's own 2 px primary border carries focus; `hide-subscript="always"` keeps the host at the 56 px field, and only forced colours add a 3 px `Highlight` ring | The host reserved an empty 27.2 px subscript row, so the outer ring framed a blank band and the field read as a double frame. The focus border measures 5.8:1 (light) and 10.0:1 (dark) on the drawer card |
| Bank segments | 48 px minimum width | A/B/C/D measured 41.5 px, under the 48 dp target |

Found, not changed here:

- Mobile first paint: the pad surface starts at 793 px on a 390x844 phone (rail 267 + header 190 + audio 135). Leading with the pads, or folding the rail into a drawer, is a `/redesign` change to the section order.
- Landscape 844x390 is a ten-screen column, for the same reason.
- The snackbar overlaps the top of the first pad row when the pads begin at the fold.
- Sample-load failure summaries (`error.samples.*`) are built from a formatted
  string, so only they still keep the language they were raised in.
- `m3e-dialog` exposes no description hook, so the consequence text is not the dialog's `aria-describedby`.
- `m3e-slider-thumb` overwrites `aria-valuetext`, so the master gain is announced as 0.9 rather than 90 %.
- The select row inside a form field is 27 px tall; the 56 px field host is the tap target.
- No online/offline indicator, and the app still ships as one 228 KB gzip chunk.

### Round 5 (copy quality, untested viewports and visual consistency)

Three evaluators, none repeating a previous lens: a Japanese-copy/localization
auditor, a viewport/magnification pass (768, 820, 1024, 1920, 2560, a 1 px width
sweep, 125–400 % zoom, text-only scaling), and a measured visual-consistency
audit. 1 + 5 + 9 findings, no blockers.

Fixed here:

| Finding | Change |
| --- | --- |
| Error banner froze in the language it was raised in | Services throw `LocalizedError(key, params)`; the banner stores `{key, params}` and translates on render, so a language switch re-renders an open error. `errorLang` is gone. |
| Every `@m3e/web` control had no hover state | `--md-sys-state-*-state-layer-opacity` was unitless (`.08`), which `color-mix()` ignores. Now `8%`/`10%`/`16%`; measured hover delta 0 → visible on buttons, lists and icon buttons. |
| English lost every M3 line-height | The compatibility block repeated weight, line-height and tracking as `--x: var(--x)`, i.e. 60 self-referential declarations. Removed; English body-small is 20 px again instead of `normal`. |
| Empty step cells at 1.62:1 | Cell border uses the `outline` role (4.33:1 light, 5.87:1 dark) with a darker 2 px downbeat rule. |
| Rail 7 px below its neighbour | The sticky offset (88 px) exceeded the resting offset (81 px). Both now derive from `--app-bar-height` + `--app-gutter`; measured 81/81. |
| Long project lists unreachable | A sticky rail taller than the viewport pinned its first rows. Above 981 px it is now a bounded scroll container (803 px at 900 px tall); the last of 12 projects is reachable and page scroll is unaffected. |
| Pads card had three left edges | The header, surface and hint share one 760 px column (600 px on short screens); title, bank control and grid now start and end on the same pixels. |
| Default project name froze at mount | The field follows the locale while it still holds the untouched default. |
| BPM error was the range hint | New `project.bpmError` string in the error slot; the hint stays for the idle state. |
| `meta[name=description]` stayed Japanese | `useT` now updates it with the active locale alongside the title. |

Copy, all in both locales: キット → プロジェクト; 空 → なし next to the pads'
own label; オーディオを読み込む → サンプルを読み込む in the サンプル card;
パターン → シーケンス inside one dialog; 消去 → クリア; `1-4` → `1〜4`;
half-width `(ms)` → `（ms）`; ASCII colons → `：` with a closing 「。」; samples
counted in 件; `${name} を削除` keeps the Latin↔Japanese space; ヒット → ノート;
「タッチパッド」 (a laptop touchpad) → タッチ操作のパッド; EN `1 hits` → `1 hit`.

Found, not changed here:

- The 981–1265 px band shows 10–15 of 16 steps. The grid needs 864 px and the
  editor column is 656 px at 1024 once the rail is present. Stacking the rail
  would show all 16 but push the pads down, which is worse for the main task, so
  the panel scrolls. A `/redesign` decision, not a normalization one.
- Text-only enlargement does nothing: all 20 type-scale sizes are px. Converting
  them to rem changes every layout that survives today at 200 % text, so it needs
  its own pass.
- The 2-column property grid leaves 622 px empty at 1024 because the sample card
  is 911 px tall next to a 289 px MIDI card.
- `project.version` (a sync revision counter) is still shown as 「バージョン 5」.
- `m3e-slider-thumb` overwrites `aria-valuetext`, so the master gain is announced
  as 0.9 rather than 90 %.

## Evaluation round 6 (2026-12-09)

Three independent evaluators ran against the production preview: a first-session
cognitive walkthrough, a failure-injection pass, and a computed-style audit. The
findings below changed behaviour; the ones left open are listed at the end.

| Change | Why |
| --- | --- |
| The Audio card is rendered before a project exists | The documented first step is the audio gesture, and the first screen offered no way to learn whether the browser can make sound. Starting the context does not touch project state. |
| Record armed while stopped reads 録音待機 / Armed, not 録音中 | Capture needs the transport (`sequencer.ts`), so the old label promised a take that could never be saved. The summary line states 再生すると録音します instead of the quantize note until playback starts. |
| Creating a project no longer pulls focus into the rail's name field | The pad shortcuts are advertised in the same viewport; a focused text field turned the first `Q` into `q` appended to the next project's name. Focus stays on 作成, or in the field when the user pressed Enter there. |
| The reason Play is disabled sits directly under the transport | At 1280 x 900 the previous hint was 956 px below the buttons and the Audio card 1 021 px above them. |
| Pad shortcuts are not the only path: the same reason appears in the pad notice | Already true; kept as is. |
| MIDI Learn is disabled until MIDI is enabled with an input, and says so | Arming it without Web MIDI left ラーニング中... waiting indefinitely; the explanation was in a different card. |
| `engine.state` failure copy is localized instead of a raw DOMException | A full disk produced `The quota has been exceeded. QuotaExceededError: ...` in a Japanese interface, with no recovery step. `error.storage.quota` states that nothing was saved, that existing projects are intact, and what frees space. |
| The audio engine subscribes to `statechange` | A context suspended by the OS kept saying オーディオ準備完了, accepted pad hits into a dead context, and left the transport showing 停止 while frozen. The Audio card now reports オーディオが中断されました and the transport disables itself; restarting audio restores both. |
| The audio-load effect no longer depends on `t` and only retracts its own error | A language change re-ran the effect and deleted an unrelated banner, which regressed the round-5 fix. |
| A new attempt clears the previous banner | A successful retry left the failure banner next to the success notice. |
| A repeat press within one second is the same press; a deliberate same-name project is allowed | The old guard claimed 同じ名前のプロジェクトがすでにあります, a constraint storage does not have, and editing the field bypassed it. |
| `toAppError` maps quota failures; MIDI denial throws `LocalizedError` | Both paths stored a translated string, which froze in the language they were raised in. |
| A render failure shows a recovery surface instead of an empty page | `AppErrorBoundary` states that projects and samples are stored in this browser and offers one reload action. The durable data is untouched by a render crash, but the blank page read as data loss. |
| Numeric surfaces use `font-variant-numeric: tabular-nums` | Pad numbers, MIDI notes, step numbers, dates and sample sizes change in place; proportional digits shifted the layout on every update. |
| The app bar's content shares the body's centred column | The bar stayed full-bleed at x = 8 while the body capped at 1600 px, so the title was 168 px / 488 px off at 1920 / 2560 and 8 px off below that. `--app-max-width` now feeds both, and the measured title-to-rail offset is 0 at 320, 390, 1280, 1600, 1680, 1920 and 2560. |
| The project header states that changes are saved in this browser | Local-first is the product promise; nothing on screen said a reload would keep the work. A timestamp was rejected: `projects.updatedAt` only moves on metadata edits, so it would have been stale after pad or sequence work. |

### Design-system audit (same round)

| Change | Measurement |
| --- | --- |
| The armed record pill uses `--m3e-tonal-button-selected-*`, not three `--m3e-filled-tonal-*` names that do not exist in @m3e/web 2.14.1 | The dead names left the library's secondary fill while the rule painted an `error` icon; `#b3261e` on `#625b71` measured 1.01:1. With `error-container`/`on-error-container` the pair is 12.77:1. |
| The pad border uses the `outline` role | The fill sits 1.16:1 from the card, so the hairline is the only boundary. `outline-variant` measured 1.62:1 light / 1.99:1 dark; `outline` measures 6.12:1 / 10.91:1. |
| The four light-scope `on-*-container` roles were the `*-fixed-variant` values | Restored to the M3 baseline: the selected row pair went 7.19:1 to 13.24:1, `.pad.active` 7.23:1 to 13.32:1, the error pair 7.17:1 to 12.77:1. The dark scope already matched. |
| Every rule that takes a type role now takes all five metrics | 15 rules had size only, so step numbers rendered weight 400 where label-small is 500, and the skip link inherited body-large's 23.8 px line box on 14 px text. `.pad-name` keeps label-large's weight on purpose and says so. |
| `.pad` and `.sequence-cell` set `font: inherit`; the cell sets `padding: 0` | They were the only rendered boxes on Chrome's UA 13.3333px Arial, and the cell kept the UA 1px/6px padding. |
| The selected project row shapes through `--m3e-list-item-container-shape` | The radius was on the host; the painted surface inside the shadow root stayed 0 px, so the "you are here" band was the only square surface in a 12 px card. |
| Step columns floor at 48 px, not 44 px | The cells measured 44 x 48 at 390 px against a documented 48 x 48. The matrix scrolls inside its card either way; at 1280 x 900 the extra floor costs a 50 px internal scroll and no page overflow. |
| Focus and pressed state layers are 12 %, hover stays 8 % | MD3 spec values; pressed previously equalled hover at 10 %, so pressing gave no additional feedback. |

Found, not changed here:

- Import sits 2 013 px below the selected pad at 1280 x 900, after the whole
  sequencer. Moving the sample card beside the pads changes the page structure,
  so it belongs to `/redesign`.
- Settings has no app-bar entry point and moves to y = 2 987 once a project
  exists. Adding a persistent settings affordance is new navigation.
- No in-app theme control: the interface follows the OS. Adding a 自動 / ライト /
  ダーク control is a new setting.
- Pads 1–4 show the same glyph as their shortcut chip (`1 1`). Renaming the pad
  index to the `A1` form used by the sample card and the aria-labels is a small
  change with a real cost for users who think in MPD218 pad numbers; left open.
- The keyboard legend stays under the 4 x 4 grid (below the fold at 900 px).
  Moving it above the pads adds height ahead of the primary surface.
- A failed pad assignment can leave an imported sample unassigned. `importSample`
  and `savePad` are separate transactions; making them one changes storage
  semantics and needs its own pass.

## Evaluation round 7 (2026-12-09)

Lenses this round: assistive-technology semantics, runtime performance on a
throttled CPU, and the returning user with twelve projects and forty samples.
The accessibility and "heavy data" evaluators returned PASS-WITH-ISSUES; the
performance evaluator returned FAIL on first paint (see below).

| Change | Measurement |
| --- | --- |
| One live region, mounted once; the text is cleared and re-set instead of remounting the region with a new `key` | A live region that is replaced per message is invisible to assistive tech. The region now stays and a duplicate notice is still announced because its text empties first. |
| The sequencer summary ends with 再生中 / 停止中 and counts only the visible bank's hits | Transport start and stop were announced nowhere; the counter read 25 hits over a bank holding 24. |
| `.sequence-cell` has no colour transition | The playhead moves the `.current` class 8×/s and each transitioned background repaints 16 cells. At 4× CPU: 40 long tasks / 3 863 ms blocked / 20 fps before, 0 long tasks / 60 fps after (300 frames in 5 s, worst frame 17 ms). |
| The step grid floors at 44 px per column, not 48 px | At 1280×900 the pane gives the grid 878 px; the 48 px floor needed 928 px and hid step 16 behind the fade. The grid now fits at every width ≥ 1280. |
| The playhead follows inside the step pane while the transport runs | At 390×844 the pane shows 4 of 16 steps: without following, three quarters of the loop played off-screen. Column geometry is cached on resize so the follow costs no layout read per step. |
| Project rows tighten the list-item spacing (`leading/trailing/between-space`) | The project name had 71 px of a 271 px row, so every real title clipped to ~10 characters. It has 103 px now, plus a `title` tooltip with the full name. |
| The open project and the visible bank persist across reload | Reload dropped you into the most recently modified project with bank A visible, which reads as data loss. |
| Creating a project shows a pending state (disabled, 作成中…, `aria-busy`) | The write takes ~450 ms locally; the press looked ignored. |
| Sample-panel number fields commit after 250 ms and flush on blur | Typing `0.8` fired three commits, ten IndexedDB transactions and a full refresh per keystroke. |
| The panel-header trailing count reserves 4ch and is always rendered | Measured CLS 0.0084 from the count landing after first paint. |
| `document.title` leads with the open project's name and is owned by the shell | `useT` set the title from every component that used it, so any later mount overwrote the project title with the generic one. |
| The slider host no longer carries a redundant `aria-label` | The real control is `m3e-slider-thumb`; the label on the role-less host was an `aria-prohibited-attr` violation. |
| The `.sequence-corner` header uses visually-hidden text instead of `aria-label` | `empty-table-header` fired on every editor surface; the accessible name is unchanged. |
| Step cells dropped their `title`, which duplicated their accessible name | Each cell's position was spoken twice. |
| The projects rail title is a level-2 heading | The rail's heading was a `span`, so the heading outline started below it with no entry for the project list. |

Found, not changed here (with the reason):

- **First paint waits for a 960 KB chunk.** Nothing renders until React commits
  (FCP 776 ms local, 2 264 ms Slow 4G, 3 492 ms at 4× CPU; the first control
  arrives at 4 862 ms at 4× CPU + Slow 4G, behind a 1.6 s long task). Fixing it
  means route-level code splitting, a prerendered shell or an SSR pass, which
  changes how the app boots, so it is a `/redesign` item.
- **Below 980 px the instrument sits under the project list.** At 390×844 with
  twelve projects the rail is 1 323 px and the pad surface starts at 1 836 px;
  at 320×844 the first pad starts at 817 px even with one project. Reordering
  sections on compact windows is a structural change (and would make the visual
  order differ from the DOM order for screen readers), so it needs the user's
  decision: either the pad surface moves above the rail on compact, or the rail
  collapses into a drawer.
- Pad-level parameters (gain, pan, pitch, trim, choke) have no cue on the pad
  surface, and the built-in "settings dialog" the evaluator expected does not
  exist: settings are a card in the side column.
- Text scaling: the type scale is px, and the library's form field fixes its box
  at 56 px with no part or height hook, so scaling the tokens in rem made the
  label collide with the value from an 18 px root up. Measured and reverted;
  page zoom still scales everything.
- The master-gain slider still writes localStorage on every pointer move, and
  the Material layer is 57 % of script bytes. Both are noted for a later pass.

## Evaluation round 8 (2026-12-10)

Three lenses not used before: cross-browser rendering (Firefox and WebKit against
a Chromium baseline), the truthfulness of the local-first claim plus its attack
surface, and two tabs on the same database. Verdicts: FAIL on concurrent
sessions (one blocker), FAIL on privacy (one blocker), WebKit broken by the
Playwright build itself, Firefox usable with one defect.

| Change | Measurement |
| --- | --- |
| The data-URL check walks the payload instead of matching one regular expression | The old pattern blew the stack above ~5 M characters: a 4 MB sample failed in 227 ms with `RangeError: Maximum call stack size exceeded`, and the app's own 20 MB export (27 984 294 B) could not be imported back. An 11.2 M-character URL now validates; a corrupted one is still rejected. |
| `patchPad` / `updateProjectDetails` merge onto the stored row; the UI no longer writes whole rows from its own snapshot | Two tabs produced five silent overwrites, three of them permanent: A's rename was gone after B changed the BPM, A's gain after B's pan, B's pan after A's clear. Now A's name and B's 133 BPM both survive a reload (measured). |
| Every committed write is announced on a `BroadcastChannel`; other tabs re-read (120 ms coalesce) | After a delete in one tab the other kept rendering and triggering the deleted project. It now shows the empty state within 1.2 s with no reload. The writing tab ignores its own message, so a sequencer hit does not re-read the project. |
| `audioEngine.retainSamples` drops decoded buffers that left the project | A sample deleted in another tab kept sounding (`trigger` messages 7.9–14.5 s after the delete) and "Restart audio" did not unload it. |
| Missing rows during a save raise `error.data.changedElsewhere` instead of "Pad not found." | The old wording pointed at identity, not at "this was deleted in another tab". |
| `X-Frame-Options: DENY`, `frame-ancestors`, CSP, nosniff, Referrer-Policy, Permissions-Policy via `security-headers.conf` | From another origin a transparent frame plus a decoy button created a project and deleted the only local project in two clicks. Headers now measured on `/`, `/sw.js`, `/sample-worklet.js`, `/manifest.webmanifest`, `/favicon.svg` and `/assets/*` in the built container; the app boots, starts audio, toggles a step and switches 日本語↔English under the CSP with an empty console. The file is included again inside each `location` that sets `Cache-Control`, because `add_header` there would otherwise drop the inherited headers. |
| A static boot shell in `index.html` shows the brand and an indeterminate bar until the first React commit | With the bundle delayed 2.5 s at 4× CPU: FCP 5 340 ms → 564 ms, and the screen showed "WebMPC" from 1.2 s instead of nothing for 5 s. Fixed-position, so it contributes CLS 0; `App` and the crash boundary both remove it, so it can never cover the UI. |
| Storage failures are mapped to localized copy (`error.storage.unavailable`, `.blocked`) | With IndexedDB removed the banner showed Dexie's raw English message and a tinyurl link; it now reads 「このブラウザではローカル保存が許可されておらず…」 with no English on screen. |
| `requestMIDIAccess` is bounded at 20 s and its own failure is not reported as a denial | Firefox never settles the request with the pref off: 8 s of 「MIDI を要求中」 with a disabled button and no explanation. The panel now shows 「このブラウザでは Web MIDI を利用できません」 and the button stays disabled; a timeout says so instead of claiming the user refused. |
| The selected pad persists with the project and the bank | Reload jumped back to pad 1, so a user working on pad 5 lost their place every time. |
| Below 600 px a pad grows to 104 px tall instead of staying square | At 390 the pad was 77×77 with 102 px of content, so the MIDI note was clipped away entirely and two-line names never fit. Measured: the note now ends at 95 px inside a 102 px box. |
| `.dockerignore` excludes `reports/` | 277 MB of evaluation screenshots went into every image build context. |

Found, not changed here (with the reason):

- **No code splitting: one 967 KB chunk, zero `import()` calls.** The boot shell
  fixes what the user sees, not how much work the main thread does; a phone still
  spends ~3 s parsing it. Splitting the settings, dialog and sync surfaces is a
  build-architecture change.
- **Safari and iOS Chrome remain unverified.** The Playwright WebKit build has no
  Web Audio symbols and cannot store a Blob in IndexedDB, so its failures are the
  build's, not the app's; a real Safari has never run this code.
- **The container needs the compose network to start** (`host not found in
  upstream "pocketbase"`). Pre-existing: nginx resolves the proxy name at boot.
- `connect-src` allows `https:` because the optional PocketBase target is a
  build-time value and may be cross-origin; everything else is `'self'`.
- A `title` tooltip on pads would re-introduce the double announcement the step
  cells were cleaned of, so truncated pad names rely on the accessible name.

## Evaluation round 9 (2026-12-10)

Three lenses new to this project: interaction latency once the app runs, the
OS-level display adaptations (forced colours, reduced motion, 400 % zoom), and a
catalogue of every failure state. Verdicts: PASS-WITH-ISSUES (3 major, 6 minor),
PASS-WITH-ISSUES (2 major, 3 minor), FAIL (2 blockers, 4 major, 8 minor).

| Change | Measurement |
| --- | --- |
| A `@media (forced-colors: active)` block re-states the playhead, the filled step, the selected/active pad and the armed record button with system colours | In a high-contrast palette the playing column was **0 of 2 254 pixels** different from an empty cell, and the selected pad differed only by glyph antialiasing (0.39 % vs 6.73 % normally). The playhead now paints `CanvasText` on `Canvas`; the filled step is `Highlight` with a `HighlightText` dot; the selected pad takes a 3 px `Highlight` ring. |
| The toast shrinks to the viewport (`--m3e-snackbar-max-width/-min-width`) | At 400 % zoom (320 px wide) it was 344 px, running 24 px off-screen, and its hit area covered four controls. It is 194 px now and covers one. |
| Below 420 px the project-name field and the create row stack | The name field was 78 px wide in a 320 px viewport and its label lost 16 px of text to `overflow: hidden`. |
| The project rail is bounded below 980 px too (`max-height: 40dvh`) | Twelve projects put the first pad **1 873 px** down an 844 px screen; the rail scrolls on its own now and the first pad is at **888 px**. |
| A blocked IndexedDB upgrade is announced (`db.on("blocked")`) and clears on `ready` | Dexie reports a blocked upgrade as an event, never as a rejection, so the app sat on `0 件` and a spinner over intact data with no message, and `error.storage.blocked` could never appear. Measured: the banner now shows while blocked, and the two seeded projects appear without a reload once the other tab closes. |
| Rows are repaired on read (`sanitizeProject` / `sanitizePad` / `sanitizeSample`) | A project whose `name` was an object crashed the tree on every render, so the crash screen's only action re-crashed. The row now renders as `New kit` and nothing throws; rows without a usable id are dropped. |
| The crash screen offers "close the open project and reload" and "reset local data" | Reload was the only action, and a stored-record crash survived it. The reset path deletes the database behind a confirm. |
| `toAppError` uses the caller's localized key instead of forwarding `error.message` | A Japanese banner showed *"The number of hardware contexts provided (6) is greater than or equal to the maximum bound (6)."* The banner now reads 「オーディオを開始できませんでした。」 and the raw text goes to the console. |
| `AudioEngine.start` claims readiness only when the context actually reaches `running` | A context stuck in `suspended` reported "Audio initialized", enabled the transport and then displayed 再生中 with no audio graph. It now waits up to 1 s, stays `ready: false`, shows 「ブラウザにオーディオをブロックされています」 and disables 再生. |
| A pad hit while its sample is still decoding no longer raises a banner | The first tap after opening a 16-sample project was rejected with an error banner even though the pad flashed. `loadingSamples` distinguishes "still loading" from "not loaded", and a live hit ignores the former. |
| Sample import decodes the file once, not twice | `SamplePanel` decoded the file for its duration and the engine decoded it again: 277 ms at 1× CPU for a 5 MB WAV before the write. A 5 MB import now completes in 238 ms end to end. |
| Another tab's delete says so in the toast and the live region | The tab slid into the empty state silently. Measured copy and announcement after a delete in tab B. |

Found, not changed here (with the reason):

- **Project creation costs a 206–306 ms long task at 4× CPU** (351–452 ms to
  paint): one transaction writes the project, four banks and 64 pads. Making it
  incremental is a schema-level change.
- The snackbar's own 250 ms entrance transition ignores
  `prefers-reduced-motion`; `@m3e/web` exposes width, colour and shape tokens
  for it but no motion token and no `::part`, so it cannot be neutralised from
  outside the shadow root.
- The toast still overlays one focused control at 320×180 for its lifetime;
  that is the Material snackbar behaviour, recorded from round 7.
- The single 967 KB chunk stays: profiling shows the app reaches FCP 644 ms and
  is interactive at ~1.1 s at 4× CPU locally, so the remaining cost is download
  on a slow link, which code splitting only moves.

## Evaluation round 10 (2026-12-10)

Three lenses new to this project: a cold start under real bandwidth throttling
and the offline/update lifecycle, tablet-landscape touch ergonomics, and a
30-minute soak that watches heap, listeners and storage instead of one fresh
session. Verdicts: PASS-WITH-ISSUES (1 major, 3 minor), PASS-WITH-ISSUES (1
major), PASS (2 minor). No blocker.

| Change | Measurement |
| --- | --- |
| The stylesheet is inlined into `index.html` at build time (`inlineStylesheet` in `vite.config.ts`) | It was a render-blocking request *of its own*, so first paint waited for a second round trip. Against a gzip server that mirrors the production nginx: FCP at 400 kbps / 400 ms RTT fell from **1 328 ms to 1 116 ms** and at 1 600 kbps from 1 008 ms to 908 ms (median of 3). The document carries 10.8 KB gzip; no CSS file is emitted or precached; the app boots under the production `Content-Security-Policy` with the inline `<style>` (16 pads, 0 console messages, 0 violations), because `style-src` already allows `'unsafe-inline'`. |
| `public/boot-watchdog.js` turns an endless spinner into a stated failure | With the bundle request reset, the shell showed 「アプリを読み込めませんでした。通信状況を確認して、再読み込みしてください。」 in `role="alert"` with a focused 再読み込み button at **1.2 s**; with the request held open forever it appeared at **12.2 s**; a slow-but-successful load at 400 kbps (app mounted 5.7 s) never showed it. Pressing the button reloaded and mounted the app. The script is classic and separate because it has to run when the module graph does not; `load` + 4 s and a 12 s timer are the two backstops, and both stand down if `#root` has children. |
| `icons/apple-touch-icon-180.png` joined the precache | It was referenced by `index.html` and missing from the service worker: offline, every other shell asset answered 200 and this one failed. Measured offline after one online visit: icon 200, `boot-watchdog.js` 200, `sample-worklet.js` 200, 16 pads rendered. |
| The boot shell's failure state is the one place a native button is unavoidable | The Material button ships in the bundle that just failed, so the retry control is a native `<button>` with token metrics; recorded here as an exception. |

Found, not changed here (with the reason):

- **Play/Record sits 253–473 px below the first paint on every tablet-landscape
  size** (1 073 px document-Y at 768–820 tall, 1 183 at 1 112×834). The round-3
  entry claimed a height cap that would keep the sequencer on screen at
  1366×768; the rule that shipped caps the surface's *width* to 600 px instead,
  so the condition it was meant to remove is still measurable. Fixing it means
  either putting the transport above the pads or shrinking the instrument to
  ~70 px pads — both reorder or resize the primary surface, which is a
  `/redesign` decision, not a normalization. Candidate for that pass: a compact
  transport row pinned under the app bar at `max-height: 820px`.
- **A new service worker takes over silently.** `registerType: "autoUpdate"`
  activates immediately, the open tab keeps the old build and nothing tells the
  user. Prompting needs a notice with a reload action, i.e. a new control.
- **Deleted projects leave Chromium's IndexedDB pages behind** (`storage.estimate()`
  2.96 MB → 5.48 MB while every store holds 0 records; deleting the database
  released 1.39 MB). Our own re-measure shows the heap grows ~550 KB per
  create-delete cycle even when no sample was ever imported, so this is not the
  decoded-buffer path the soak pointed at; attributing it needs a heap-snapshot
  diff, which is the next soak run's first job. (Closed in round 11: both numbers
  are cache warm-up, not a leak — see the 60-cycle and 100-cycle measurements
  below.)
- **The preview server does not compress.** Every "slow network" number taken
  against :5300 is missing the nginx gzip the product actually serves (973 KB
  instead of 232 KB of script). This round measured against a gzip server on
  :5310 for that reason; future network lenses should do the same.

## Evaluation round 11 (2026-12-10)

Three lenses not used before: information encoding under colour-vision
deficiency and grayscale, Japanese locale and typography, and first contact with
an empty browser profile. Verdicts: PASS-WITH-ISSUES (2 major, 3 minor),
PASS-WITH-ISSUES (5 minor), FAIL (2 high, 2 medium, 4 low). Every blocker and
major was either fixed below or rejected on a re-measurement recorded here.

| Change | Measurement |
| --- | --- |
| The no-project card now carries `プロジェクトを作成` and `プロジェクトファイルを読み込む` | The card said 「作成または読み込んで」 and offered neither; `作成` sat in the rail and import under Settings. Both actions were absent at 1280×900 and 390×844. Now the create action produces one project through the rail's own write (one click, 1 project row), and the import action opens the real file chooser (verified with Playwright's file-chooser event). The second label differs from the Settings button because two identical accessible names on one screen are ambiguous. |
| An empty project shows `サンプルを読み込む` in the pad card | The sample card was 1 560 px below the fold at 1280 (y=2 460) and 1 965 px at 390; no string containing 「サンプル」 appeared above the fold. The callout sits directly above the grid at y=388 and its button opens the same file chooser: importing a 0.25 s WAV auto-assigned pad 1, the sample appeared in the selector, and the callout disappeared. At 390 it measures 324×122 px with 0 px document overflow. |
| Pressing a pad with no sample now says so | With audio ready, an empty pad press returned no message, no scroll and no text change in two fresh profiles. Now the notice 「このパッドにはサンプルがありません。「サンプル」から読み込んで割り当ててください。」 reaches both the snackbar and the persistent live region within 400 ms; selection still moves. |
| Japanese phrases are joined by script, not by a fixed space | `projects.deleteAria` always inserted a space: 「…デモ） を削除」 for a Japanese name. `joinJapanese` keeps the space only when the name ends in Latin or a digit (after closing brackets), so Japanese names read 「…デモ）を削除」 while `Kick` still reads 「Kick を削除」. Four unit tests cover Japanese, Latin, digits and brackets. The same helper now backs `sync.restoreAria`. |
| The project title uses the Japanese wrapping pair | At 390 px the h1 broke `…ドラムンベ` / `ース・デモ）`, orphaning the long-vowel mark; `line-break: strict` + `word-break: auto-phrase` (already used for prose) now gives `冬のセッション（深夜の` / `ドラムンベース・デモ）` with no split. Applied through the existing `html[lang="ja"]` selector list, so English is untouched. |
| The sequencer instruction moved above the grid | It sat below all 16 rows (y=2 189), so the only explanation of click-to-toggle was off-screen. It now measures y=1 400 against a grid top of 1 458. |

Rejected on re-measurement, with the numbers:

- **The selected pad is not encoded by colour alone.** The state is a 3 px
  primary ring (1 px border plus a 2 px inset shadow), and primary measures
  **5.26:1** against the pad fill and 6.12:1 against the page — the 1.41:1 in
  the report compares the ring with the *unselected* 1 px border, which is not
  the surface the ring is read against. It is also a shape difference (2.82 % of
  pixels under achromatopsia) and `aria-current="true"`, and the sample card
  names the selected pad (`パッド A3`).
- **The 390 px playhead does follow.** Sampling every 100 ms through a 20 BPM
  loop recorded `scrollLeft` 0 at step 4, then 20, 68, 116 … 404 for steps 5–13,
  keeping the current cell at x=305–349 inside a box at x=33–357. The report's
  own grayscale capture already had `scrollLeft=20` at step 5. Five of sixteen
  columns fit at 390 by design; the document does not overflow.
- **The active bank has a check icon.** Every `m3e-button-segment` renders a
  hidden check SVG in its shadow DOM and shows it when checked, so the 1.44:1
  fill is not the only cue. The `aria-checked` state matches.
- **The text-field label does not collide with its value.** The label and input
  line boxes overlap by 4.8 px, but a row scan of the rendered crop puts the
  label glyphs on rows 5–14 and the value glyphs on rows 20–34, a 6 px gap.
  The reported overlap is leading inside the boxes, not painted text.

Found, not changed here:

- **Chrome's font-size preference has no effect** because the type scale is in
  px; `body` stayed 16 px with the preference at 200 %. Converting the scale to
  rem is mechanical for our rules but the `@m3e/web` components carry their own
  px values, so a partial conversion would make sizes disagree. This needs the
  library's whole type layer, not a normalization.
- **A long sample name is hard-cut in the native `<select>`** at 320 px; the
  card below repeats the full name. Fixing it means replacing the native select
  with a listbox, i.e. a new control.
- **Two filled primaries remain pre-project** (`作成`, `オーディオを開始`). The
  documented first step is the audio gesture, and both are in different regions;
  demoting one is a hierarchy decision for `/redesign`. (Fixed in round 12.)
- **The 390 px app bar keeps only the wordmark**, the tagline is hidden by
  `max-width: 600px`. A first-time mobile user gets no descriptor; restoring it
  needs a shorter string or a second line, which is a content decision.
- Sampler jargon (`バンク`, `ヒット`, `ワンショット`, `チョークグループ`) and the
  `1` vs `A1` pad naming remain; helpers would add copy to every panel.

Closed from round 10: **the deleted-project storage and heap growth is cache
warm-up, not a leak.** Sixty create-delete cycles moved `storage.estimate()`
between 2.98 and 6.47 MB while all stores held 0 records, and the IndexedDB
directory between 0.19 and 3.65 MB; both fell back repeatedly as Chromium
compacted, and the directory measured **0.85 MB after the context closed**. One
hundred cycles grew the GC'd JS heap from 4.83 to 8.65 MB, but the per-cycle
average fell from 291 KB at cycle 10 to 39 KB at cycle 100 (4.2 KB between
cycles 90 and 100). A heap-snapshot diff between cycles 3 and 39 showed V8 code
and Blink caches (`InstructionStream`, `CSSVariableData`, `DOMRectReadOnly`,
performance entries), with no application object in the top 45 growers.

Verification: `bun install --frozen-lockfile`, `typecheck`, `lint`, `build`
(`tsc -b`), **199 tests**, `docker compose config`, and `check_material.py src`
(0 findings) passed. Twelve viewport/scheme combinations on the production
preview (320/390/768/1280/1920/2560 × light/dark) each showed 16 pads, 256 step
cells, 0 px document overflow, no error banner, no console error, and no boot
shell; an offline reload after one online visit still rendered 16 pads.

## Evaluation round 12 (2026-12-10)

Three lenses not used before: English locale quality and typography, the
on-screen keyboard shrinking the visible viewport, and a screenshot-only review
of visual hierarchy and composition. Verdicts: PASS-WITH-ISSUES (1 major, 7
minor), PASS-WITH-ISSUES (2 major, 2 minor), PASS-WITH-ISSUES (6 major, 8
minor). Both keyboard majors and the English major were fixed and re-measured;
the composition majors that need a section reorder remain redesign notes.

| Change | Measurement |
| --- | --- |
| A file the audio engine cannot decode is now one error, not a success plus an error | Importing a corrupt WAV showed `Imported corrupt.wav.` and the decode banner together, kept the sample in the library and left pad A1 assigned to it. Now the sample is removed in the same pass, the pad stays `Empty`, the selector has no entry, and the only message is `Could not decode corrupt.wav as audio. The file may be corrupt.` Reproduced twice on fresh profiles, 0 console errors. |
| `visualViewport` keeps the focused field inside the visible area | At 390×844 the focused BPM field sat at 635.6–662.8. Shrinking to 390×340 left it at 361.6–388.8 with `scrollY` still 0. After the handler: **156.8–184.0** with `scrollY` 364, fully inside `visualViewport.height` 340. The handler scrolls by `rect.top − centre` rather than `scrollIntoView`, so it also works when the browser pans the visual viewport instead of resizing the layout. |
| The snackbar moves above the keyboard and yields to a focused field | With the creation toast up, focusing BPM and shrinking to 340 left the toast at 275–324 over the field at 269.8–297, and **15/15** hit points resolved to `m3e-snackbar`. The margin now adds `--app-keyboard-inset` (the library anchors to `100vh`), and any focus in an input/select dismisses the toast: the same state has **no snackbar** and 3/3 hit points resolve to `INPUT`. |
| The delete dialog uses the visible height | At 320×280 the message scroller was 30 px for 46 px of text. `--m3e-dialog-max-height: calc(100dvh - 16px)` below 360 px height gives **46/46** and the full two lines. |
| The project rail keeps the create row reachable with the IME up | At 320×300 the rail capped at 120 px while its content was 315 px: the field showed but 作成 sat below the clipped edge. `max-height: max(40dvh, 200px)` gives a 200 px rail and the button at 231–271, inside the 300 px screen. |
| English dates follow the browser's English variant | `format.ts` mapped every non-Japanese locale to `en-US`, so en-GB showed `12/10/2026`. It now uses `navigator.language` when it is English: en-GB measures **10/12/2026**, en-US stays 12/10/2026, and a unit test covers both plus the ja fallback. |
| The rail field label fits its English field | `New project name` measured 103 px of text in a 97 px label at 1280 and clipped to `New project na…`. The label is now `Project name` (**74 px** in a 129 px field); the project list date at 320 measures 71/71 with the 11 px label size instead of ellipsizing the year. |
| Copy follows the Material content rules | `Samples card` → `Sample card` (the heading is singular), `Import / Export` → `Import and export`, hyphen ranges → en dashes (`20–300`, `1–4`), and the five `...` status strings use ``…`` in both languages. |
| One filled primary per screen, and the pad card shares the left axis | At 1280 the pad title and grid sat at x=428 while Sequence, Sample and Settings started at 369; the header card was the only tinted surface. The header now spans the card (bank control right edge 1 188 → **1 247**, matching the transport) and the 760 px instrument is left-aligned at **369**. The project header is outlined, the rail create and audio restart are tonal, and the empty-state create is the only filled button above the fold: **1** pre-project, **0** once a project and audio exist (Play is below the fold). |

Found, not changed here:

- **The instrument stays a 760 px cap.** The composition review wanted the pad
  grid to fill the 1 232 px card, which would grow a pad from 178 to 296 px;
  four rows would then be 1 184 px tall and push the sequencer two screens down.
  The cap is deliberate; the alignment around it is fixed.
- **The sample card still sits below the sequencer** (1 968 px below the pad in
  the reviewed state). The round-11 callout gives an import action at the pad
  surface, but moving the card itself is a section reorder. The right column's
  730 px gap between MIDI and Settings is part of the same reorder.
- **Sequencer height and row labels**: 1 036 px for four hits, 100 px row
  labels that truncate beside 780 px of cells. Collapsing empty rows or moving
  labels is a layout change with a new behaviour, not a normalization.
- **Latin pad names break mid-word** (`Hats_Closed_Tape_Satur` / `ated_44k.wav`).
  A two-line clamp with word boundaries needs a truncation strategy for
  unbroken file names; the ellipsis tools in CSS do not do both.
- **The English project name still ellipsizes in the 300 px rail**; the full
  name is the `title`, and lifting it to two lines changes every row's height.
- **The sequence status mixes case** (`playing` beside `Recording`). It follows
  the existing English style, and changing it is copy, not layout.
- **Composition items that are MD3-conformant**: page title 24/400 against a
  22/400 wordmark, card titles at title-medium 16/500, and the 760 px surface
  are within the type and layout scales; raising them is an expressive choice.
- **`100dvh`/`100vh`**: the app uses `100dvh`; the snackbar's library CSS uses
  `100vh` and is compensated by the inset above, not patched in place.

Verification: `bun install --frozen-lockfile`, `typecheck`, `lint`, `build`
(`tsc -b`), **205 tests**, `docker compose config`, and `check_material.py src`
(0 findings). Twelve viewport/scheme combinations (320/390/768/1280/1920/2560 ×
light/dark) each showed 16 pads, 256 step cells, 0 px document overflow, no
error banner, no console error and no boot shell.

## Evaluation round 13 (2026-12-10)

Three lenses not used before: the export/import journey, phones in landscape,
and an announcement audit of every live region. Verdicts: PASS-WITH-ISSUES (2
major, 3 minor), PASS-WITH-ISSUES (3 major, 5 minor), FAIL (2 major, 6 minor).
All four fixable majors and five of the six minor announcements were fixed; the
landscape majors need a layout that the current single column cannot provide.

| Change | Measurement |
| --- | --- |
| A corrupt file is rejected even when audio has not started | Round 12 only decoded when the engine was ready; importing before Start audio announced 「…を読み込みました」, assigned pad A1 and kept the row (`長さ不明 · 152 B`). The pre-audio path now probes the stored blob with an `OfflineAudioContext`: the banner is 「「corrupt.wav」を音声としてデコードできませんでした…」, pad A1 stays `なし`, the selector has no entry and no success toast appears. A valid WAV imported before audio still assigns pad 1 and announces its name. |
| Deleting with a toast on screen announces again | The round-12 keyboard fix dismissed any toast when an input received focus; the delete handler focuses the name field after showing the confirmation, so the polite region was emptied and never refilled (project and sample delete, 4/4). The dismissal is gone; the field-centring handler keeps the focused control above the toast, so the keyboard case still measures 3/3 hit points on the input. The delete now announces 「新しいプロジェクト」を削除しました. |
| The transport announces the verb, not the whole summary | The summary was an always-live paragraph: every Play/Stop re-read 45–70 characters, and Clear fired the summary 56–64 ms before its own confirmation. The summary is now static; a visually hidden polite status announces only 再生中 / 停止中 / 録音中 (measured: 再生中 at Play, 停止中 at Stop, summary `aria-live` null). |
| The snackbar no longer exposes a second status region | Its host carried `role=status` in the AX tree even after `aria-live` was set to off. It now sets `role="presentation"`: the visual toast remains, and the persistent region is the single announcement source. |
| Imported copies get unique, localized names | The same bundle imported twice produced two rows both `Round Trip Kit import`. The suffix is now `（読み込み）` in Japanese and ` import` in English, and `nextAvailableName` adds ` 2`, ` 3`: the measured rail is `Round Trip Kit（読み込み） 2`, `Round Trip Kit（読み込み）`, `Round Trip Kit`. Two unit tests cover the suffix and the 120-character limit. |
| Export names its file and states that it is working | The 20 MB bundle took 2.9 s with one 2.55 s long task and no feedback; the button now switches to `書き出し中…`, disables and sets `aria-busy` before serialisation, and the confirmation names the file: 「round-trip-kit.webmpc.json」を書き出しました. A rAF log for a 20 021 444 B WAV recorded two busy frames and a 1 391 ms gap, then a 26 717 518 B download in 1.82 s. |
| Focus after create lands on the new project | The create button is disabled during the write and blurred to `body`. The new row now receives focus: `M3E-LIST-ITEM-BUTTON` named 「新しいプロジェクト 2026/12/10」. |
| Audio state and the MIDI reason reach assistive tech | The audio card subtitle is a polite status (停止中 → 準備完了 measured), and the MIDI enable button is described by `midi-reason`, which carries the unsupported/permission explanation. |

Found, not changed here:

- **Landscape phones remain a single column.** At 844×390 the pad grid starts
  600 px below the fold, Play sits at 1 442 px (2.7 screens down), and four of
  sixteen pads fit at once; tapping a mid step leaves Play 313 px above the
  viewport. Fixing it means a two-column landscape layout or an 8×2 pad bank,
  which is a `/redesign` decision, not a normalization.
- **Export and import live in Settings**, 3 539 px down a 1280-page once a
  project exists; the empty state is the only place import is near the top.
  A permanent entry point is part of the same navigation redesign.
- **The export freeze is explained, not removed.** Serialising a 28 MB bundle
  still blocks the main thread for 1.4–2.6 s; a worker would be needed to keep
  the page responsive.
- **`Creating…` is still not announced** (A3): the button's `aria-busy` and
  label change are the only cues, and adding a toast for a 0.5 s write would
  compete with the completion message.
- Landscape minors: steps 15–16 need a pan (14/12/10/15 whole steps visible),
  the rail's 200 px cap cuts the selected row, 40 px icon buttons miss the 44 px
  target, the dialog scrim leaves the app bar undimmed, and rotation keeps the
  raw scroll offset.

Verification: `bun install --frozen-lockfile`, `typecheck`, `lint`, `build`
(`tsc -b`), **207 tests**, `docker compose config`, and `check_material.py src`
(0 findings). Twelve viewport/scheme combinations each showed 16 pads, 256 step
cells, 0 px document overflow, no error banner, no console error and no boot
shell; an offline reload still rendered 16 pads.

## Evaluation round 14 (2026-12-10)

Three lenses that had not been used before: a library at scale (66 projects, 120 samples), browser print/PDF output, and 200 % text expansion with English copy. No blocker; the library and print evaluators lost their report to an API failure after finishing the measurements, so their raw JSON and 14 PDFs in `reports/material-ui/round13/{library-scale,print-pdf}` were used and every fix below was re-measured by the lead. The text evaluator's 107-state report is in `reports/material-ui/round13/text-expansion/report.md`.

| Decision | Evidence |
|---|---|
| The creation form stays one click away at 66 projects | The rail's inner list measured 5 931 px and the form sat 5 128 px above the scrollport. `.new-project` is now sticky inside the rail only (≥981 px): at `scrollTop` 1 488 the form is at y=81 and accepts typing; at 390 it stays `static` and the page still scrolls it away, with 0 px document overflow. |
| Project names get two lines in the rail | With 66 projects the one-line 103 px box showed 35 distinct labels for 66 names: 22 collision groups, 53 rows, and three `Harbor Lights` rows read as the same 13 characters. A two-line clamp made 22/22 test names distinct, including the three `Harbor Lights` and a 119-character Japanese name; 6 of 22 very long names are still clamped, with the full name in `title`. |
| 200 % text no longer widens the document | Error banner at 390: document 492 → 390, callout 388 → 286, dismiss button 64 px fully visible (was x 412→476). Dialog title `min-width: 0`: header content 399 → 327 at 390 JA and 318 → 280 at 320 EN, close button inside the surface. JA sync row 327 → 320 after `.button-row { min-width: 0 }`. Pad keyboard badge right edge 65 ≤ pad right 92 at 320 after `.pad-index { flex-wrap: wrap }`. |
| The app prints as a kit sheet, not a screenshot | `@media print` hides the app bar, rail, snackbar, dialogs, audio, MIDI, sync and settings cards, prints pads as 8 columns without badges, lets all 16 steps escape the screen scroller, and forces a light palette. A4 measurement: 4 → 2 pages, 11 → 16 visible steps, 38 → 6 elements crossing a page boundary, dark theme prints `rgb(255,255,255)` with `rgb(0,0,0)` text, and the screen's computed styles are byte-identical before and after print emulation. |

Found, not changed here:

- **Form-field labels still overlap their values at 200 % text.** `@m3e/web` floats the label with a px offset while its font grows; the app-side mitigation `top: -0.85em` clears the overlap but also lifts every label 10 px at 100 %, so this belongs in the component.
- **The snackbar's 108 px of content is still laid out as a 64 px box at 200 %**, leaving 44 px (including the dismiss icon) below the screen. The height comes from the component; the suggested `height: auto` was not validated.
- **Text-only zoom is not a browser setting in Chromium.** The evaluator doubled every computed font-size and line-height at runtime (method D in the report) and repeated the horizontal checks with line-height untouched, which gave identical overflow numbers.
- **Print still takes 2 pages** with a 6-row sample list; a 120-sample project will paginate the sample table. One page would mean hiding the sample list.
- **Project creation grows from 117 ms to 260 ms between 5 and 60 projects**, consistent with rendering 60 rail rows; fixing it needs row virtualization, not a normalization.
- **There is no search or filter for 66 projects**, and the full name is only in a hover tooltip, so a touch user cannot read a clamped 119-character name.
- Landscape structural items and the export/import location recorded in round 13 are unchanged.

Correction to round 10: the storage growth attributed to unreleased IndexedDB pages was `navigator.storage.estimate()` lag. With a 2 s settle, importing a 2.66 MB WAV raises usage from 3 045 572 to 5 712 068 bytes, and deleting the project returns it to exactly 3 045 572 on all four cycles. The app retains no blob or page.

## Evaluation round 15 (2026-12-10)

Three lenses that had not been used before: tab visibility and background audio, a fully dense pattern (96 events) at 20/120/300 BPM, and browser navigation/page lifecycle. No blocker, one major, seven minor. The major is fixed; the minors are either browser semantics or visual timing, recorded below.

| Decision | Evidence |
|---|---|
| A stalled tick can no longer fire the missed steps as a burst | `planSequenceSteps` skipped only when more than a whole pattern was behind, so a 1 s stall re-fired up to eight steps with `delaySeconds = 0`: 74 of 101 triggers late, 54 identical-onset pairs, and a 12 s freeze produced 8 simultaneous hits and 136 of 188 playhead gaps under 5 ms. Steps now older than `now − 50 ms` are dropped and the cursor realigns: after a 12 s freeze the next 400 ms had 0 triggers and 3 playhead changes, the following 3 s had 10 triggers, 0 zero-delay and 0 identical onsets with 23 playhead changes, and a 30 ms stall still played all 8 hits in 2 s. Three unit tests cover the tolerance, the just-late step and the 12 s resume. |

Found, not changed here:

- **A bank switch under 4× CPU blocks 144–173 ms** and the playing column skips 2–5 columns before catching up. The pad surface re-renders 16 pads; memoizing the grid is the likely fix, not a normalization.
- **The playing column trails the audio command by 55.8–75.9 ms** at every tempo (110.5 ms before the column change at 120 BPM, 14.1 ms at 300 BPM). The position timers are wall-clock `setTimeout`s; a rAF-driven playhead keyed to the audio clock would tighten it.
- **Browser Back does not close an open dialog; it leaves the site** (dialog open, `history.length = 2`, Back lands on `about:blank`). Standard SPA behaviour without a router; adding history entries for dialogs would be a navigation redesign.
- **Reload during the first ~40 ms of a sample import keeps the sample and blob but drops the pad assignment** (sample still selectable, no corruption), and **reload while Record is armed drops the arm silently**. Both are session-state semantics, not data loss.
- **bfcache eligibility could not be measured**: the harness's own same-origin image→image control also failed to restore, so `persisted` never became true. The app registers `pagehide` only and does not set `no-store`.
- **A truly hidden tab was not producible in this Chromium session** (second page, minimized window and `Page.setWebLifecycleState('frozen')` all left `visibilityState = 'visible'`). The evaluator reproduced the level that actually breaks this app — the main thread not being scheduled — with calibrated 1 s stalls, 12 s and 25 s blocks, and 4× CPU throttling.

Rejected finding: the dense-pattern evaluator reported that an out-of-range BPM "reverts to 120 with no error text, no `aria-invalid`, no announcement". On the same build, typing 5, 19, 301, 400 and 9999 and pressing Enter produced the error slot 「BPM は 20〜300 の範囲で入力してください。」 and `aria-invalid="true"` every time; the field-level error was already there.

Dense pattern held up: 96 clicks produced exactly 96 selected cells; trigger messages were 98.4–100 % of nominal at all three tempos; 10 recorded taps quantized correctly with 1.8–3.4 ms tap-to-trigger; Stop took 55 ms; the playhead stayed inside the grid at 1280×900.

## Evaluation round 16 (2026-12-11)

Three lenses that had not been used before: touch gestures and accidental activation, editing while the transport plays, and destructive-dialog safety. No blocker, two majors, six minors. Both majors and four minors are fixed; the remaining two are navigation/design decisions recorded below.

| Decision | Evidence |
|---|---|
| A scroll that starts on a pad stops that pad's voice | The pad still fires on `pointerdown` (latency), but a touch that travels more than 10 px, or a `pointercancel`, now sends `stopPad`. A 3 s sample swiped from pad A1 measured `trigger` at 5 073 ms and `stopPad` at 5 107 ms (34 ms), with one stop message; before, a one-shot kept playing because `stopPad` was skipped for one-shots. |
| A tempo change keeps the pattern's phase | `setBpm` re-anchored the last scheduled step instead of `stop()` + `start()`. At a 120→90 commit the playhead continued 3→4→5→6 at 166 ms intervals (no step 1, no skipped step); 120→174 continued 9→10→11 at 83 ms, and the measured rate was 11.5 steps/s at 174 BPM. The playhead is now driven by one `requestAnimationFrame` loop reading the audio clock, not one `setTimeout` per step. |
| Deleting a sample also removes the steps that pointed at it | The transaction now deletes `sequenceEvents` for the affected pads, and the panel asks the sequencer to re-read them. While playing, deleting pad A1's sample left `sequenceEvents` 0, the summary `0 ヒット`, and 0 filled cells (was 8 dead events, "8 ヒット", 0 triggers). |
| Destructive dialogs say what is lost | Project delete appends 「この操作は取り消せません。」; Clear names the number of hits (「このパターンの8件のヒットを…」); sample delete names the pads (`…「r16_pad0.wav」を削除し、A1 の割り当ても解除しますか？`). |

Found, not changed here:

- **Switching banks while playing keeps sounding the old bank** while the grid shows the new bank and its hit count: 51/51 triggers stayed on A1 at ~4/s across A/B/C/D, with the summary reading 「バンク B · 0 ヒット」. Whether a bank switch should stop the transport or the pattern should be per-bank is a `/redesign` decision.
- **The first Tab after a dialog opens is swallowed** for about 250 ms: focus is `BODY` at 182/227 ms and reaches キャンセル at 277 ms, the component's open animation. The dialog still focuses キャンセル before 削除, and immediate Enter/Enter at 60 ms deletes nothing.
- The residual visual lag between the worklet trigger message and the painted column was not separately proven after the rAF change; the playhead rate and phase were.

Destructive-dialog safety held up: both dialogs focus キャンセル first (the danger button is never initial), 12 Tabs and 12 Shift+Tabs never leave the dialog, immediate Enter/Space do not delete, Escape and scrim clicks cancel and restore focus to the opener, double-click opens one dialog, sample deletion leaves no dangling `sampleId`, and a colliding import keeps the existing project and appends `… 2`.

## Evaluation round 17 (2026-12-11)

Three lenses that had not been used before: a 19-format audio import matrix, project/sample names and exported file names, and the sample/pad parameter editor. No blocker, four majors, thirteen minors. All four majors and the cheap minors are fixed; the rest are recorded below.

| Decision | Evidence |
|---|---|
| Importing before Start audio records the real length | The import probe now returns the decoded duration, so a 0.5 s WAV imported with audio stopped stored `durationMs = 500` immediately (was `長さ不明` until the first Start audio for all 19 formats). |
| A second error replaces the first banner | The banner was keyed per error to re-announce identical messages, and keyed replacement left stale copies: three failed imports produced two `.error-region` elements that survived re-renders until reload. The banner is now a stable node; a hidden assertive `role="alert"` clears and re-sets the message. Measured: three failures → 1 region, dismiss → 0, hidden alert carries the message. |
| Trim fields reject what cannot play | Start 5000 ms on a 0.5 s sample was stored and posted to the worklet, producing silence; End 100 with Start 200 did the same. Both are now rejected, the stored value is kept, and the field shows `aria-invalid` with 「開始位置はサンプルの長さより前にしてください。」 / 「終了位置は開始位置より後にしてください。」 and resets to the stored value. End 2000 ms on the 0.5 s sample clamps to 500 instead of being stored verbatim; the End label says 0 means "to the end". |
| Ranges and gestures are written down | The panel now states pitch −24〜24, gain 0〜1.5, pan −1〜1, that the same choke group cuts, and that a one-shot plays to its end after release. |
| Names survive the export round trip | The name inputs cap at 120 characters; import reserves room for the suffix and the ` 2` counter (a 120-character name imports as 116 characters ending 「（読み込み）」, then 118 ending 「（読み込み） 2」); the export slug caps at 80 code points and prefixes Windows device names (`CON` → `_con.webmpc.json`, matching what Chromium saves). |

Found, not changed here:

- **Importing the same file twice creates two sample rows and two blobs** (3 rows/3 blobs after mono → stereo → identical stereo, 86.2 KB duplicated). Deduplicating by the stored SHA-256 is a data-model decision, not a theme fix.
- **A truncated WAV is accepted** and imported as its decodable 90 ms with a success toast; it is a partially valid file, not a decode failure.
- **A 1-sample WAV shows `長さ不明`** (`durationMs = 0`), no NaN.
- **No waveform or trim marker**, and **no reset** for pad parameters: the panel is 528×850 px with no canvas/svg/audio element, and restoring defaults took 20 UI actions.
- **Two projects with the same name produce identical delete-dialog text**, so the copy cannot say which copy is being deleted (deletion uses the right id; a display name or timestamp would be needed).
- **Choke did not demonstrably cut a 4 s voice in the evaluator's five runs**; the worklet path reviews correctly (it stops voices of the same choke group at the new trigger), so this is left unresolved rather than claimed fixed.

Held up: all 19 matrix formats (8/16/24/32-bit float, 8–96 kHz, mono/stereo) imported and posted triggers with durations within 3 ms; corrupt text-as-WAV and zero-data WAV left 0 sample rows and an empty pad with the file name in the error; invalid Windows characters and path traversal were slugged out; a 141-character toast stayed 358×70 px at 390.

## Evaluation round 18 (2026-12-11)

Three lenses that had not been used before: an installed PWA on an unstable network, a full or nearly full browser storage quota, and low-vision zoom with OS accessibility media (page zoom, forced colours, increased contrast). No blocker, three majors, eight minors. All three majors and four minors are fixed; the rest are recorded below.

| Decision | Evidence |
|---|---|
| The rail's scrollport holds the create form and project rows | Below 981 px the rail was capped at `max(40dvh, 200px)`: at 150 % zoom on a 1280×900 window (CSS 853×600) the 240 px box opened with an 83 px create form and 58 px of list padding, and **0 of 7 project rows were fully visible**; at 390×844 the same cap left **1 of 7**. The belt is now `max(72dvh, 200px)` (432 px / 608 px) and the create form is sticky there too, so at `scrollTop` 0 the CSS-853 case shows **2 rows, the 1024 case 4, the 390 case 4**, and the form stays at the top of the box instead of scrolling away. |
| The confirmation toast is in the flow, not over the step grid | At the bottom of the window the toast covered two rows across a quarter of their width for 6 s and `elementFromPoint` returned the toast: rows 13 and 14 overlapped by 37.7 px and 7.3 px at 1280×900, rows 7 and 8 by 16.7 px and 28.3 px at 853×600. The element now sits under the workspace and renders its card on `::after`, so it reads in the order it happened and covers **0 of 256 cells** at 390, 1280 and 1920. The element cannot be laid out in flow itself: an open popover is placed at the viewport origin by the browser regardless of the author sheet — `position: relative; inset: auto`, a layered rule, and an inline style written after `showPopover()` all measured `inset: 0px …` at `0,0`. `display: contents` moves the painted box to a pseudo-element, which has no popover state. |
| Forced colours keep the four beats apart | The beat rule set `border-inline-start-color: CanvasText`, but the browser rewrote it, so beat and empty cells both measured `1px rgb(0,0,0)` and the matrix read as one lattice. The downbeat now also carries a 12 % CanvasText wash on the Canvas background with `forced-color-adjust: none`: beat reads `3px` + `color(srgb 0.88 0.88 0.88)`, empty `1px` + white. |
| Increased contrast reaches the instrument | `prefers-contrast: more` changed nothing: pad and cell borders, fills and label colours were byte-identical with the setting on. The two structural hairlines now go to the full on-surface role, and the playhead and the current project row gain a 2 px outline. Measured: cell border `rgb(121,116,126)` → `rgb(29,27,32)`. |
| The sync panel says the device is offline | A failed sync on a train read as a PocketBase problem: the panel printed the same 「PocketBase が設定されていません」 and 「未同期」 online and offline. It now listens to `online`/`offline`, prints 「この端末はオフラインです。同期には接続が必要ですが、再生と編集はそのまま続けられます。」 and 「未同期（接続なし）」, and returns to the plain copy when the link comes back. |
| Settings says where the work lives | `navigator.storage.persist()` is requested after the first write and Chromium refused it in every measurement, while no screen mentioned that the local copy is the only copy. Settings now carries 「データの保存場所」 with the storage location, the eviction risk and the export as the backup. |

Found, not changed here:

- **Offline is otherwise complete.** With the service worker active, `set_offline` + reload returned the app from cache in 173 ms with 16 pads, the project, 3 samples and 4 filled steps, 0 unhandled exceptions and 0 4xx/5xx; creating, importing, assigning, programming, exporting (36 448 B) and reloading all worked offline, and cutting the link mid-write of a 4.21 MB WAV left `samples 1 / sampleBlobs 1` with no orphan. The precache covers all 6 document references and 4 icons with no external font or CDN.
- **Storage exhaustion is already contained.** With `QuotaExceededError` injected into `sampleBlobs.add`, `samples.add`, `pads.add` and the 8-store import transaction, every case rolled back to the pre-action state (`samples 0 / sampleBlobs 0`, `projects 0 / pads 0`, import target unchanged), the banner was a single Japanese callout, and a reload showed no dangling reference. Chromium's own quota could not be forced (`Browser.setStorageQuota` does not exist and `Storage.overrideQuotaForOrigin` was a no-op at this version), so this is a synthesised `DOMException`, not a real full disk.
- **No usage meter and no progress for large samples**: 42 MB imported in 1.2 s with no progress bar; a meter is a new feature, not a normalization.
- **Page zoom itself could not be reproduced**: Playwright has no browser-zoom API, so 125/150/200 % were emulated by shrinking the CSS viewport with a matching `deviceScaleFactor`. Pad and cell sizes held (pads 137.5–184 px CSS, cells 44×48 px) and no condition produced horizontal page overflow.
- **The forced-colors snackbar** becomes a white box with a thin outline over a white page; the library's own `@media (forced-colors: active)` rule sets `Canvas`, and the in-flow card now carries a 2 px top rule to read as a separate surface.
- **`prefers-reduced-motion`** already collapses the pad and cell transitions (18 animated elements → 2, both library-owned) and the toast and dialog animate nothing measurable, so nothing was added there.

## Evaluation round 19 (2026-12-11)

Completion pass instead of a new lens. The full check suite, a 12-viewport production smoke and a create → program → play → reload run were repeated against the production build; one measurement artefact turned out to be a copy problem.

| Decision | Evidence |
|---|---|
| The sequencer says it is loading instead of 「0 ヒット」 | The pattern is read after the pads render, so the summary line published a hit count for events that had not arrived. Reloading a four-step pattern, the timeline showed 「0 ヒット」 over an empty grid for 2 frames (96 ms) on desktop and for 499 ms at 4× CPU (pads at 1,702 ms, pattern at 2,201 ms). While the pattern is not ready the line now reads 「パターンを読み込み中…」 / 「Loading pattern…」, the grid carries `aria-busy`, and the count appears only with the loaded events: 0 frames with 「0 ヒット」 at 1× and 4×. |

Held up in this pass: 12 viewport × theme combinations (320/390/768/1280/1920/2560 in light and dark) rendered 16 pads and 256 cells with 0 px horizontal overflow, no error banner and 0 console errors; creating 「Finish run」, toggling pad 1 / step 1, starting audio from a click, playing (the playhead advanced 1 → 7 in 700 ms), stopping and reloading kept the project name, 1 filled cell and 「1 ヒット」, with 0 console errors; `bun install --frozen-lockfile`, `typecheck`, `lint`, `build` (`tsc -b`), 211 tests, `docker compose config`, `check_material.py src` (0 findings) and `git diff --check` pass.

## Evaluation round 20 (2026-12-13)

A reported defect rather than a lens pass: the pad surface listed pad 1 in the
top-left corner, so the grid read downward, while the MPD218 puts note 36 (pad
1) at the bottom-left. Fixed by flipping the rendered rows only.

| Decision | Evidence |
|---|---|
| The pad surface is drawn bottom-up like the hardware | Pads 13-16 now occupy the top row and pad 1 sits at the lower-left, matching the MPD218. `padIndex` keeps its meaning (0 first), so stored pads, MIDI notes 36-51 and the `1 2 3 4 / Q W E R / A S D F / Z X C V` shortcuts are unchanged: pad 1 still shows `1` and `MIDI 36` and now sits at the bottom. Only the grid placement flips (`getPadRowPosition` / `getPadColumnPosition` in `src/utils/padLayout.ts`). The step matrix reuses the same helper, so its rows read 13, 9, 5, 1 from top to bottom and a row label still matches the pad above it. Arrow keys follow the drawn surface: ArrowUp moves toward higher pad numbers. Measured at 320, 390, 768, 1280 and 1920: rendered order `[13 14 15 16] [9 10 11 12] [5 6 7 8] [1 2 3 4]`, sequence rows `13, 9, 5, 1`, ArrowUp from pad 1 → pad 5 and back, 0 px horizontal overflow, 0 console errors. |
| Column and row placement are 1-based | `gridColumnStart: 0` and `gridRowStart: 0` are invalid CSS and were dropped, which first rendered pad 9 at the left of its row and left pads 13-16 auto-placed on a fifth row. The surfaces now place `row + 1` / `column + 1`. |

## Evaluation round 21 (2026-12-13)

Three lenses, none used before: the musical expressiveness of the pattern, the
reversibility of every action, and the interactive state matrix.

The three reports converged on one shape: the stage still let a single surface
decide whether the page scrolled, and the sequencer could record dynamics that
nothing on screen could show or set.

| Decision | Evidence |
|---|---|
| The sample editor moves into the drawer | It was the last panel on the stage that configures rather than performs — what a pad plays, how loud, where it starts — and its 444 px under the pads was the only remaining reason the page scrolled. With it in the drawer the document is exactly the viewport at 1280×720, 1366×768, 1440×900, 1600×1000, 1920×1080 and 2560×1440: zero page scroll on every desktop size tested, where 1366×768 used to need 1 065 px. The stage is now pads and pattern only, which is what `App.tsx` has claimed since the stage layout. |
| The app bar tempo field is capped at 56 px | An 83 px field inside a bar with no vertical padding put the field's top edge on y=0: the window cut its outline and the floating label sat above the border it belongs to. Measured 84 px bar → 65 px, and the field is fully visible. The error message is dropped out of flow (`position: absolute`, one line, 232 px) instead of growing the sticky bar from 65 to 121 px over a 118 px column of wrapped red text. |
| The step row height follows the window | The grid starts 224 px down the document and used to be a fixed 32 px row: sixteen rows needed 597 px and a 768 px window had 528 px to give, so the last three pad rows were off screen on the most common laptop. `clamp(24px, (100dvh - 350px) / 16, 32px)` with a 2 px row gap measures 26 px rows at 1366×768 and 28 px at 1440×800. The first version of this check counted rows inside the viewport but not inside the scroller, so it reported sixteen at 1366×768 while the sixteenth sat 19 px below the clip; the measurement now intersects every clipping ancestor. Sixteen of sixteen rows are fully visible from 1366×768 up. At 1280×720 fifteen fit and the grid scrolls 22 px: sixteen rows at the 24 px WCAG 2.2 target floor need 485 px and that window leaves 463 px, so the floor wins over the last row. |
| A set step fills in proportion to its velocity | `velocity` was stored per hit and paid out 15.6 dB of range through the worklet, and every cell rendered as the same solid block whatever it held. `getStepLevelPercent` maps 0.05-1 to a 38-100 % fill and the cell carries it as `--step-level`; measured 51/68/84/100 % for 0.25/0.5/0.75/1 in light and dark. The 6 px dot moved from the cell centre to the bar so it does not float on empty surface at a low level. |
| Shift-click sets a step's strength | Placing a step by hand always wrote velocity 1, so a pattern programmed on screen could not hold a single accent while a recorded one could. Shift-click and Shift+Enter walk 25 → 50 → 75 → 100 % and wrap; an empty cell starts at 25 %. Verified: plain click 100 %, then 51 → 68 → 84 → 100 → 51 %, Shift+Enter on a focused cell 100 → 51 %, plain click still clears. The hint line names the gesture in both locales. |
| Clearing a pattern can be undone | The confirmation named the count honestly and then nothing followed it: 28 hits cost 28 taps plus perfect recall to restore. `sequencer.clear()` now keeps what it removed and the snackbar offers 「元に戻す」 for 9 s; measured 192 hits → 0 → 192 restored with 48 cells refilled. This is the app's only undo and it is one level deep, which is what a snackbar can honestly promise. |
| The snackbar takes pointer events only when it has an action | It was click-through by design, with a measured reason: a 107 px box for a 49 px card swallowed taps on the rows beneath. That rule also made the new Undo unpressable — the click landed on the step cell behind it. The class only appears where the action button exists, and the actionable box measures 49 px tall, so nothing overhangs. |
| A dialog opened from the drawer owns Escape | The drawer's document-level Escape handler ran first, so the first press closed the drawer and left the project-delete dialog behind with no backdrop and its confirm button still live; the second press reached the dialog. The handler now returns early while `m3e-dialog[open]` exists. |
| Deleting a sample says how many steps it destroys | `storage.ts` deletes every `sequenceEvent` on every pad that used the sample. The dialog named the pads and stopped there, so the pattern lost hits the user was never told about. The count now appears in the same sentence. |

Measured after the change (production build, one project with a 16-step pattern):

| Viewport | Document height | All 16 rows visible | Step row height |
|---|---|---|---|
| 1280×720 | 720 px (= viewport) | 15 of 16 (grid scrolls 22 px) | 24 px |
| 1366×768 | 768 px (= viewport) | yes | 26 px |
| 1440×800 | 800 px (= viewport) | yes | 28 px |
| 1280×900 | 900 px (= viewport) | yes | 32 px |
| 1920×1080 | 1 080 px (= viewport) | yes | 32 px |
| 390×844 | 844 px (= viewport) | pad pane by design | 32 px |
| 768×1024 | 1 024 px (= viewport) | pad pane by design | 32 px |

## Stage layout (redesign round 1)

The measured problem: at 1280×900 the document was 3,149 px tall (3.5 screens)
because nine cards stacked in one column, and the property cards left about
730 px empty beside the pads. Replacing a pad's sound — the operation a sampler
is for — took four scrolls out and back. At 390×844 it was 4,188 px (5.0
screens) with the sample library 1,906 px below the pads.

The chosen structure keeps every feature and changes only where things live.

| Decision | Evidence |
|---|---|
| The app bar carries the transport | Play, record, and settings are icon buttons in the app bar, with the pattern summary beside them. The three verbs were in a card header that scrolled 1,400 px above the grid they act on. On a phone the summary is hidden so the project name keeps its width. |
| Starting audio sits in the app bar when not ready | The setup card moved into the drawer, which would have made the documented second step («start the audio engine from a user gesture») unreachable with the drawer closed. The app bar shows a filled 「オーディオを開始」 until `audio.ready`. Both surfaces call `useAudioControl`, so one start path exists. |
| Stages: pads + sample side by side, pattern full width | At ≥900 px the stage is two columns (pads left, sample right) with the step matrix on the second row; below that the three stack in document order. Document order is pads → pattern → sample, so on a phone the step grid follows the pads directly instead of sitting behind 444 px of sample controls, and the tab order matches what is drawn (no CSS `order`). |
| The pad grid is capped at 520 px | Pads are square, so the previous 760 px cap made the surface 760 px tall on every desktop. 520 px gives 124 px pads at 1280 and puts the first step rows on the same screen. |
| Pad parameters and shortcuts collapse | Six parameter fields plus two hint paragraphs were 751 px under the sample selector. They are now a `<details>` (`ゲイン・パン・ピッチ・トリム・チョーク`, 44 px). The keyboard-shortcut line became `キーボードショートカット`. The empty-library callout moved into the sample card next to the import button, so `pads.noSamples` still appears exactly where it is actionable. |
| Project metadata collapses | The name and BPM fields plus the local-save note are a `<details>` row (`テンポと詳細 · 120 BPM · バージョン 1`, 50 px). The app bar already shows the name and the summary line already shows BPM. |
| The project list, audio card, MIDI, sync, and settings live in a drawer | `m3e-drawer-container` in the `end` slot, `end-mode="over"`, opened from the app bar. It is lifted out of the flow into a fixed full-viewport layer: in the document flow it started at y=413 of a 900 px viewport and the page behind it intercepted every tap. Focus moves to the drawer heading on open and returns to the trigger on close; Escape closes. |
| The transport hook is shared | `useSequencerTransport` holds snapshot, play/record toggles, the clear confirmation, and the announcement. The card and the app bar read one hook, so they cannot disagree about whether the transport is running. `SequencerPanel` takes `showTransport={false}` in the stage layout. |

Measured after the change (production build, one project):

| Viewport | Document height before | after | Pattern starts at |
|---|---|---|---|
| 390×844 | 4,188 px | 1,654 px | 691 px |
| 768×1024 | — | 1,608 px | 763 px |
| 1280×900 | 3,149 px | 1,219 px | 763 px |
| 1920×1080 | 3,032 px | 1,219 px | 763 px |
| 844×390 | 3,534 px | 1,608 px | 763 px |

Verified in the same run: 16 pads and 64 step cells at every size, 0 px
horizontal overflow, 0 error banners, 0 console errors. Interaction: the drawer
opens with focus on its heading, Escape closes it and returns focus to
`設定とデータ`, the app-bar title shows the project name, 「オーディオを開始」
reaches `audio.ready`, record arms (`録音待機`), play shows a current column,
stop clears it, a pad press and a step toggle both register (`1 ヒット`), and
both disclosures expand. Light and dark both render with no overflow.

## Evaluation round 21 (2026-12-13): what a surface owns

Three independent evaluators measured the stage layout: a first-run user, an
information-architecture audit, and an expert working a twenty-minute session.
Their shared verdict was that the split was right but two surfaces had lost
their contents.

| Finding | Evidence | Decision |
|---|---|---|
| The step matrix had four rows for sixteen pads | `rows` grouped pads into drawn lines and rendered `rowPads[0]`; 12 of 16 pads had no row, so their steps could not be programmed by pointer or keyboard. `sortPadsForSurface` now returns one entry per pad, top row first: 13,14,15,16 … 1,2,3,4. | **Blocker, fixed.** 256 cells at every size, row labels match the pad above them. |
| Every step row sat below a 900 px fold | At 1280×900 the first row was at y=912; at 390×844 at y=886. The pad surface was 520 px tall regardless of the window. | **Major, fixed.** The pads column is `clamp(396px, 42dvh, 520px)` — the surface is square, so its width is its height — and the matrix scrolls inside its own box (`max-height: clamp(180px, 46dvh, 560px)`). 2 rows visible at 1280×900, 4 at 1920×1080, was 0 at both. |
| "Stop all" disappeared exactly when there was something to stop | The audio card only renders before `audio.ready`, so the button measured 1 → 0 the moment the engine started, and it was absent from the drawer too. | **Major, fixed.** The app bar shows Stop all beside the transport once audio is ready; the drawer keeps the state text and Restart. Measured 1 → 2. |
| Tempo could only be edited 1,509 px down the page | Opening the disclosure, scrolling 400 px and typing: four actions. `BPM` was displayed in three places and editable in one. | **Major, fixed.** The app bar carries the tempo field wherever it fits; the pattern card carries it below 720 px. One writer (`App.saveBpm`), persisted across reload (measured 120 → 140 → 140). |
| The same status sentence was printed twice | App bar chip and pattern card, 400 px apart. | **Fixed.** One line, above the grid: `16分音符1小節 · バンク A · 0 ヒット`. The chip is gone, which also gave the app bar back the width the project name needed at 390 px. |
| Renaming lived in the tempo disclosure | Project CRUD was split across two surfaces: list in the drawer, rename at document y=1,509. | **Fixed.** The name field sits above the project list. `テンポと詳細` no longer exists. |
| The drawer stayed open after a project switch | `autoClose=false`; every switch cost a second press. | **Fixed.** `onProjectOpened` closes it; measured `true`. |
| A toast is a confirmation, not a control | Its box is 107 px tall for a 49 px surface and ran 91 px past the fold; only 16 px was visible while the box still swallowed taps on the rows it covered. | **Fixed.** Anchored to the bottom edge, `pointer-events: none`, and the library's own surface instead of a pseudo-element card. 0 covered cells, fully visible. |
| A step on a pad with no sample counted as a hit and played silence | 4 hits, 0 `trigger` messages, no warning. | **Fixed.** The panel says the step will be silent and points at the sample loader. |
| Pads touched each other at 1280 | The column allowed a 75.5 px track while `min-height: 84px` forced an 84 px square, so the 8 px gaps collapsed. | **Fixed.** The column minimum is 396 px = 4×84 + 3×8 + 34 px of card padding. Pads measure 84.5 × 84.5 with 8 px gaps. |

Rejected after re-measure: the app bar as a six-job surface (the subtitle moved
to the empty state, the chip is gone, and the tempo field earns its place);
MIDI across three surfaces (Learn stays beside the pad it assigns — moving it
away from the pad costs a surface switch for the operation it names); the
drawer holding the project list (used once per session, and it now closes on
selection); hand travel to 設定とデータ (1,093 px at 1280, but it is a
once-per-session target and the 6-item drawer is the cost of the stage).

Verified on the production build: 12 viewport/theme combinations at 16 pads,
16 sequencer rows, 256 cells, 0 px horizontal overflow, 0 banners, 0 console
errors. Document height 3,149 → 1,200 px at 1280×900 and 4,188 → 1,868 px at
390×844. Full flow (create → program → start audio → play → stop → rename →
switch → reload) passes with the tempo and the renamed title surviving.

## Evaluation round 22 (2026-12-13): the pattern beside the pads

Three independent evaluators measured the round-21 build through three lenses
that had not been used before: the musical meaning of the step model, the honesty
of the microcopy, and completing every task from the keyboard alone. Their
reports agreed on one structural fact that my own measurement confirmed: the
pattern still could not be read as a pattern.

| Finding | Evidence | Decision |
|---|---|---|
| The matrix was stacked under everything, so at most three of sixteen rows were on screen | 1280x900: `.sequence-scroll` began at y=753 with a 414 px window and the document was 1,200 px; 390x844: y=691 with **no** step row on the first screen and a 1,868 px document; 1024x768: 0 rows. | **Major, fixed.** From 1,280 px the stage puts the matrix in the second column and the pads in the first, so the pattern is beside the instrument: 16 of 16 rows fully on screen at 1,280, 1,366, 1,440 and 1,920, no inner scroll, document 1,084 px. Row height drops 48 to 32 px and the step floor 44 to 40 px only in that layout, which is what buys sixteen rows under an 84 px app bar. |
| Below 1,280 px the pad surface and the pattern cannot share the screen, and the pattern lost | At 390x844 the pads card is 610 px and the pattern began 691 px down a 1,868 px document: zero step rows on the first screen. | **Fixed.** A pane switch (`パッド` / `パターン`) shows one at a time below 1,280 px. Pattern pane: 16/16 rows at 768x1024 (document exactly 1,024 px), 11/16 at 390x844 and 1024x768; document 1,207 to 1,032 px at 390 and 1,139 to 949 px at 1024x768. Record, play and stop stay in the app bar, so switching panes never takes the transport away. |
| Step 1 was drawn exactly like steps 5, 9 and 13, and step 16 had no closing edge | Light theme: step 1 and step 5 both measured `2px rgb(73,69,79)` with the same number colour, and nothing in the UI named the bar end. A 16-step loop had no visible wrap point. | **Major, fixed.** `.bar-start` draws a 3 px on-surface rule on step 1 plus a label-large step number; `.bar-end` closes step 16 with the same weight. Measured 3 px `rgb(29,27,32)` against 2 px `rgb(73,69,79)`, number 14 px against 11 px. |
| Typing a tempo did not change the tempo until the field lost focus | The field showed 240 while the transport ran at 125 ms/step; after Enter it was 62.4 ms/step. | **Major, fixed.** The digits drive `sequencer.setBpm` as soon as they form an in-range number; the project write still waits for blur, so a four-digit typo never reaches IndexedDB. Measured mean step interval 118 ms to about 57 ms with the field still focused (20 ms polling). |
| Focus fell to `BODY` after starting audio, committing a tempo, and creating a project from the empty screen | `document.activeElement` was `body` in all three cases, so the next Tab restarted at the top of the page. | **Major, fixed.** Start audio and Stop all are now one element that changes its label, icon and variant in place, so focus survives the swap (measured: focus stays on the button, whose text becomes 「すべて停止」). Enter in the tempo field commits without blurring. Creating from the empty screen falls back to the pad surface when the drawer that owns the row is shut. |
| The settings drawer is modal for focus but not for the keyboard | With focus inside the drawer, `Q` and `2` still played and selected pads behind it; `hasOpenDialog()` only knew about `m3e-dialog[open]`. | **Major, fixed.** Any surface that traps focus publishes `data-modal-surface="open"`, and `isModalSurfaceOpen()` in `utils/keyboardTarget.ts` is the single predicate. Measured: `A` with the drawer open left the selection at pad 0, and the same key after Escape moved it to pad 8. |
| Vertical arrow keys slid sideways at the top and bottom rows | `ArrowDown` from pad 4 went to pad 1 and `ArrowUp` from pad 13 to pad 16: the index was clamped, so the column changed under the move. | **Fixed.** Leaving the grid is a no-op (`undefined`), and the move is computed from the focused pad rather than the selected one. The regression test was rewritten to cover eight cases. |
| The clear control did not exist in the stage layout | `showTransport={false}` dropped the whole header group and Clear was inside it; the confirm dialog stayed in the code, so a recorded pattern could not be erased. A search for 「クリア」 among the controls measured 0. | **Fixed.** The pattern card always carries Clear, disabled while the pattern is empty. Measured: 1 control, the dialog opens with 「パターンをクリアしますか？」, clearing leaves 0 filled cells and the notice 「パターンをクリアしました」. |
| Starting audio produced no visible confirmation | The only change was a labelled button turning into an unlabelled icon; 「オーディオ準備完了」 lived inside the closed drawer. | **Fixed.** The start path posts a notice (which is also the live-region announcement) and the same button now reads 「すべて停止」 instead of being an icon. |
| 「MIDI を解除」 silently destroyed the selected pad's note assignment | Measured `MIDI 36` to `MIDI 未設定` with no dialog and no notice, while 「サンプルを削除」 on the same card confirms first. | **Fixed.** Relabelled 「ノート解除」 and followed by 「ノート割り当てを解除しました」. |
| One concept, three names | The pane said 「パターン」 and the card 「シーケンス」, and the clear dialog used both. 「割り当て済みサンプル」 was paired with the value 「なし」. The status line read 「16分音符1小節」 with no space where every other number has one. | **Fixed.** Pattern everywhere (`sequencer.title`, `clearTitle`, `snackbar.sequenceCleared`); 「このパッドのサンプル」 and 「未割り当て」; 「1小節（16分音符）」. The record button now says 「録音を停止」 instead of 「録音待機を解除」 while it is recording, and the English status fragments start with a capital. |
| A label was clipped at every desktop width | 「終了位置（ms・0で最後まで）」 measured 152 px in a 143 px slot at 1,280, 1,366, 1,440 and 1,920 px. | **Fixed.** 「終了（ms・0=最後）」 and "End (ms, 0 = end)" fit without an ellipsis at every width measured. |
| Two adjacent fields in the drawer both read 「プロジェクト名」 with the same value | Renaming the open project and naming a new one were one word apart. | **Fixed.** 「現在のプロジェクト名」 and 「新しいプロジェクト名」. |
| The playhead was a hue swap only on filled cells | Primary against tertiary measured 1.00:1 relative luminance in both themes, so a fully filled row showed the playhead only by its empty neighbours. | **Fixed.** A 3 px `on-tertiary` bar rides on top of either fill. |
| `m3e-snackbar` joins the tab order while it is visible | Its closing button made the toaster a tab stop for six seconds. | **Deferred.** Removing it needs a library change; the notice is the live region and the button is a real action. Recorded here. |

Rejected after measuring: keeping the 48 px step row in the wide layout (16 x 48
plus the header is 849 px, and no desktop window fits that below an 84 px app
bar); dropping the sample card from the stage entirely (it is the only place a
pad's sound is chosen); leaving the wide breakpoint at 1,240 (1,240 to 1,277 px
clipped step 16 by up to 38 px, and 1,280 is where the pane first measures
802/802).

Verified on the production build: 20 viewport and theme combinations at 16 pads,
16 rows, 256 cells, 0 px horizontal overflow, 0 banners, 0 console errors, and no
clipped label. End-to-end: create, program, clear (dialog and notice), start
audio (notice, focus stays), type a tempo without blurring (the transport doubles
in speed), open the drawer (pad shortcuts blocked, Escape restores them), and
arrow keys that stop at the grid edges.

## Evaluation round 22 (2026-12-13), second pass: one pattern, four banks

Three evaluators took lenses this project had never used: cross-bank coherence
during performance, the motion language, and live window resizing. The first
found the round's real defect, and it was a data-loss trap rather than a layout
one: the project holds **one** 16-step pattern, the matrix draws **one** bank,
and every surface that counts, clears or explains the pattern was written as if
the two were the same thing.

| Finding | Evidence | Decision |
|---|---|---|
| Clearing from a bank that looks empty deletes the other banks' hits | A1 on steps 1/5, B1 on 3/7: bank D showed 0 filled cells, `クリア` was enabled, and confirming removed all four events. The dialog counted 4 while the grid showed 0. | **Blocker, fixed.** The message states the total, says how many are off this grid (`うち4件は表示中のバンクではなく…`), and offers the undo it now really has. `sequencer.clearMessage` takes `others`. |
| The status line said `0 ヒット` while thirteen hits played | 12 hits across A/B/C, bank D selected: `再生中 · 1小節（16分音符） · バンク D · 0 ヒット`, 13 triggers in 2.1 s. | **Major, fixed.** `ほか4件` / `+4 in other banks` in the same line, from `countOtherBankHits`. |
| Nothing on screen located a hit outside the visible bank | 256 cell labels read `パッド N、ステップ M` with no bank; the only bank text outside the pad panel was the status line. | **Fixed.** Steps that hold a hit in another bank carry a 4 px dot under the step number and say so in the column header's label (`getOtherBankHitSteps`). |
| Sequenced playback never lit a pad | `.pad.active` measured `[]` through a whole bar while four A1 hits sounded; `flashPad` was only called from live input. | **Fixed.** `SequencerPanel` lights the pads on each played step, so the surface shows what the transport is doing. |
| The clear dialog claimed the deletion was final | `この操作は取り消せません` sat above a snackbar offering `元に戻す` for nine seconds. | **Fixed.** The copy names the undo instead. |
| The toast entered by squashing its own text, then left in one frame | `matrix(1,0,0,0.800,0,0)` → 1.0 over 250 ms, rect 39→49 px; exit measured 13.8 ms with no fade, normal and reduced motion alike. | **Fixed.** `transform: none` on the host keeps the library's opacity fade, which is the one motion both directions share. |
| `prefers-reduced-motion` still animated two app-owned chevrons | `transform 0.2s` on `.pad-hints > summary::after` and `.pad-params > summary::before` under `reduce`. | **Fixed** by removing both transitions: `<details>` snaps its panel, so the marker was the only thing moving while the content jumped. One rule less, no motion left to reduce. |
| A lit pad changed its outline and label in one frame while its fill ramped | `background-color` was the only transitioned property; `border-color` went `primary` → `transparent` at 0 ms. | **Fixed.** `border-color` and `color` join the 100 ms transition. |
| Dragging across 1 279/1 280 dropped keyboard focus to `<body>` | Focus on `パッド 13、ステップ 1` at 1280×900, one-pixel resize to 1 279: the panel went `display: none`, 16 rows → 0, `activeElement` = `BODY`, and returning to 1280 still left focus on the body so the next Tab started at the toast. The tempo field at 720 and the pane switch at 1 280 did the same. | **Major, fixed.** `useFocusContinuity` remembers the last focused element inside the stage; when a resize hides it, it re-opens the pane that held it and puts focus back, polling a few frames because neither the media query nor the React render lands in the resize's own frame. |
| A landscape phone used a third of the width and needed 429 px of scroll | 844×390: the pad grid was sized from width alone (520×520 in a 390 px window), pads started at y=606, 4 of 16 on screen, document 819 px. 740×360 and 932×430 were the same shape. | **Major, fixed.** `(min-width: 600px) and (max-height: 560px)` uses the wide layout — pads left, pattern right, no pane switch — and bounds the surface by `min(56dvh, 100dvh - 200px)`. The 84 px pad floor is released here (it broke the square, not the target), the pad label keeps its number and drops two lines that were cut mid-glyph, and the matrix keeps its 24 px rows and scrolls in its card. 844×390, 932×430, 740×360, 640×360 and 600×400 now measure document height = viewport, 16/16 pads, 0 px horizontal overflow. |

Rejected after measuring: animating the bank swap (the segmented control takes
200 ms while 16 pads swap in one frame — the pads are an instrument surface and
an instant swap is the behaviour a player needs; the mismatch is recorded, not
animated); moving the playhead off `requestAnimationFrame` (a 240 ms main-thread
block still advances the highlight three steps while the audio keeps time — the
fix belongs on the audio thread, not in this round); hiding the pattern card's
tempo field in short landscape (below 720 px the app bar does not carry it, and
a tempo control that exists on neither surface is worse than a 48 px one).

Verified on the production build: 28 size-and-theme combinations (14 sizes ×
light/dark) at 16 pads, 256 cells, 0 px horizontal overflow, 0 clipped labels,
0 console errors, and document height = viewport at every one of them. End to
end: create, program two steps, shift-click to strength 51 %, start audio, play
(playhead reaches step 10), stop, open the drawer, Escape, clear, undo (2 cells
restored), reload (2 cells still there). Focus continuity: four pivots restore
focus — 1 280→1 279 (pane switches to the pattern and the same cell takes
focus), 1 279→1 280 (focus stays), the pane switch at 1 280 (focus moves into
the grid), and 721→720 (focus moves to the card's tempo field).

## Evaluation round 23 (2026-12-13): the pad's state, and the wait before the app

Three lenses, none used before: the cold load a first-time visitor actually
experiences, whether the mix is observable at all, and how a user gets a pad or a
project back to a known-good state.

The three reports converged on one sentence: the app could describe a pad's
parameters but not its *condition*. A pad at gain 0 was pixel-identical to one at
gain 1.5 — 0 of 7 225 pixels differed, with the same accessible name — the only
way to compare two pads was to open the drawer twice (8 actions), and once a pad
had been tuned there was no path back: 29 interactions of blind retyping, because
"the default" was defined only inside `defaultPad()`.

| Decision | Evidence |
|---|---|
| The factory values have one definition | `PAD_DEFAULTS` in `src/utils/padDefaults.ts`; `defaultPad()` seeds from it, the editor compares against it, and the reset writes it. Recorded here because "reset" is meaningless while two places can disagree about the default. |
| One tap puts a pad's sound back | The pad editor's disclosure now opens on a reset row and its summary counts the drift: 「パッドの設定（3 件変更）」 after three edits, the button disabled and 「すべて初期値のままです。」 when nothing moved. Measured: 7 parameters at 0.8 / −0.4 / 5 / 60 / 120 / "A" / one-shot-off → one press → 1 / 0 / 0 / 0 / — / — / on, 0 dots left; the undo restored 0.8 / −0.4 / 5 / 60 / 120 / "A" / off, and the stored row matched. The MIDI note is deliberately *not* reset: it maps a controller, not a sound. |
| The undo reaches the drawer's own layer | The toast sat at `z-index: auto` under the modal drawer's 20, so every undo raised *from the drawer* — which is where the pad editor lives — hit-tested `m3e-drawer-container` and could not be pressed. At 30 the action button's centre hit-tests the snackbar itself, its box is 49 px tall, and clicking it restored the seven values. |
| A muted pad is visible, and comparable | Each pad draws a 2 px bar at the bottom edge whose fill is `gain / 1.5`: 67 % at unity, 33 % at 0.5, 100 % at 1.5, and an empty **error-coloured** track at 0 — a shape, so it survives grayscale, and a colour, so "silent on purpose" reads differently from "played softly". The exact value stays in the drawer's field and in the pad's accessible name (「…、−6 dB」 / 「…、消音」, empty at unity). A corner tag carrying the number was built first and removed: an 85 px pad has three lines of text, and the tag landed on the keyboard badge. |
| The pad's own text fits its box | Those three lines measured 97 px inside an 85 px pad: the MIDI note crossed the bottom edge with 12 px of overflow, which the old viewport-only checks never saw. 8 px of padding and a 2 px gap fit the stack in 82 px, and the level bar moved into the padding that leaves free (`bottom: 3px`), clear of the note's descender box by 2 px. |
| Escape in a field cancels the edit | The fields commit on blur, so closing the drawer with Escape *saved* a typo: typing 0.2 into gain and pressing Escape stored 0.2 and closed the drawer. Now Escape with a changed draft reverts it, keeps focus, and keeps the drawer open (measured: drawer open, field back to 0.8, stored gain 0.8); Escape on a clean field still closes the drawer. The choke field does the same. |
| Escape in the drawer reaches a dialog first | (round 21) — unchanged, but the reset row sits inside the same panel, so its confirm-less undo depends on it. |
| A shut disclosure takes no space | Chrome gives a closed `<details>` content `content-visibility: hidden`, which stops painting but keeps layout: the hidden sentence below the pad grid held 46 px, and at 360 × 740 the document measured 747 px in a 740 px window with that sentence cut in half at the fold. `:not([open]) > :not(summary) { display: none }` removes it from layout (the paragraph keeps its `id`, so `aria-describedby` still reads it). 360 × 740 is now exactly 740 px. |
| With audio off, the pad hint is a sentence, not a disclosure | Its summary and its content were the same sentence (`pads.hintNoAudio`), so the control opened onto what it already showed. It is a plain paragraph until audio starts, and the disclosure appears when it has shortcuts to reveal. |
| The short-landscape matrix stops promising a fit it cannot make | Round 22 recorded "36 px of document scroll" for the two smallest landscape windows; re-measured, they carried 52 px (640 × 360) and 75 px (600 × 400), because the 246 px header constant no longer matched a header that wraps the tempo field into three lines (269 px). The narrow rule now uses its own measured constant with a two-row floor, and the audio-start sentence — a second copy of what the app bar says — is hidden in that geometry. Both sizes now measure exactly the viewport (640 × 360 → 360 px, 600 × 400 → 400 px) with three step rows. |
| The boot shell says what it is doing | Six seconds of flat screen with no words, and `#boot` was `aria-hidden`: at t = 3 s the accessibility tree held five unnamed nodes and no focusable element. It is now `role="status"` with 「アプリを読み込み中です… Loading the app…」, and after 8 s it says the wait is long rather than pretending to know how long. |
| The watchdog fails on evidence, not on a deadline | The 12 s deadline declared a *working* download dead: on 120 kbps the shell flipped to "did not load" at 14.02 s while the app committed at 18.37 s, and the retry button threw away the 245 kB chunk in flight and started it again (a second false failure at 27.39 s, the app at 32.4 s). The watchdog now fails only when the entry script errors, or when it has finished downloading and the app still has not committed. Re-measured at 120 kbps / 2× CPU: still `role=status`, `failed: false` at 14 s and 16 s, app at ~18 s; a blocked script still fails in 0.3 s with the retry focused. |

Measured after the change (production build, Service Worker blocked):

| Viewport | Document height | Pads | Step rows in the scroller |
|---|---|---|---|
| 360×740 | 740 px (= viewport, was 747) | 16 | pane by design |
| 390×844 | 844 px (= viewport) | 16 | pane by design |
| 600×400 | 400 px (= viewport, was 475) | 16 | 3 of 16, scrolls inside |
| 640×360 | 360 px (= viewport, was 412) | 16 | 3 of 16, scrolls inside |
| 740×360 | 360 px | 16 | 4 of 16, scrolls inside |
| 844×390 | 390 px | 16 | 5 of 16, scrolls inside |
| 932×430 | 430 px | 16 | 6 of 16, scrolls inside |
| 1280×720 | 720 px | 16 | 16 of 17 row boxes, 10 px of internal scroll |
| 1366×768 … 2560×1440 | = viewport | 16 | all rows, no scroll |

## Evaluation round 24 (2026-12-13): what a number is worth, and what a touch is worth

Three lenses, none used before: how numbers are formatted and labelled, what a
pad means across the life of its sample, and whether the instrument survives two
fingers.

| Decision | Why, and what it measured |
|---|---|
| A gesture on the instrument does not pinch-zoom the page | `touch-action: manipulation` on `.pad` allowed pinch, so two fingers drifting apart on two pads were cancelled at 16 px and the whole app zoomed to 1.86-3.97x — and stayed zoomed through a reload, after which a tap on a pad's own rectangle hit nothing. `.pad`, `.pad-grid` and `.sequence-scroll` now allow `pan-x pan-y` only. Measured: 8 x 8 px of drift per finger, 2 pads still held, `visualViewport.scale` 1.000 before and after, 0 `pointercancel`. The trade-off is deliberate: browser zoom (Ctrl +) still enlarges text past 200 %, which is what WCAG 1.4.4 asks for; a pinch on a 4x4 pitch of fixed targets is a mis-hit generator. Pinch stays available everywhere outside the grids. |
| A control answers while a finger is elsewhere | Chromium synthesises no `click` while a second touch point is down, and Play, Record and the step cells only listened for `click`: hold a pad and the transport is dead. Those controls now act on `pointerup` when `pointerType === "touch"`, and the click that follows a single-finger tap is dropped by timestamp (`event.detail !== 0` keeps keyboard clicks working). Measured with two real CDP touch points: Play toggled 再生 → 停止 with a pad still held; a step cell went `aria-selected` false → true; a plain single-finger tap still toggles exactly once. |
| One pad can be held by several contacts | The pad kept one pointer id, so a second finger re-fired the sample and the first release cut the voice the other hand was sustaining. It now keeps a set: the first contact triggers, the last release stops. Measured: two contacts on one pad → `held` true, 0 stops after lifting one, `held` false and 1 stop after lifting both; no stuck `.active`, no stuck capture. The 10 px move-cancel went with it — `pointercancel` already reports a gesture the browser took over, and the threshold was cutting chords that never scrolled anything. |
| The ring means contact, the fill means sound | A one-shot pad cannot honestly stay filled while a finger is down, so a held pad draws a 2 px `secondary` ring inside the border while `.active` keeps meaning "sounding". |
| A new sample re-fits the trim, and says so | The pad's seven sound settings belong to the pad; a trim does not. `startMs 1200 / endMs 1800` survived a swap from a 2.0 s file to a 0.9 s one: the pad showed the new name, played nothing, reported no error, and refused the stored value when the user finally touched the field. Assignment now tests the window against the new length, resets it to the whole file when it does not fit, and says 「前のトリムがこのサンプルに収まらないため、0〜900 ms に合わせました。」. Both paths (file import and the selector) go through the same check. |
| A hit whose pad has no sample looks different from one that plays | Clearing a pad keeps its steps, and the grid drew them exactly like live hits while the transport played silence. Such a cell now takes `.dormant`: the `outline` role instead of `primary` (4.33:1 light / 5.87:1 dark against the card, opacity 0.75), a 2 px bar through the middle, and 「…、サンプル未割り当て」 in its name. The status line adds 「うち N 件はサンプル未割り当て」 (measured: 「1 ヒット · うち 1 件はサンプル未割り当て」). The rule has to follow `.filled` in the file, because a dormant hit *is* a filled hit and `.filled` re-declares `--step-bar`. |
| A step announces its velocity, not its bar | The bar starts at 35 % so the quietest ghost note stays visible, and the cell announced that fill: velocity 0.25 said 「強さ 51%」. The name now uses `getStepVelocityPercent` (25 %) while `--step-level` keeps 51 % for drawing. |
| A number field holds a value it can actually set, and says so | Typing 5 into the 0-1.5 gain field stored 1.5 with no word; typing 0.123 stored a value its own 0.05 step could not produce and lit Chromium's English validation message inside a Japanese UI. `commit` now clamps to `[min, max]`, snaps to the step from `min`, and shows 「範囲外だったので 1.5 にしました。」 until the next edit. Each field also carries its own range as supporting text (「0〜1.5・0.05 刻み、1 が 0 dB」, 「−24〜24 半音」, 「0〜900 ms」), which replaces the one paragraph that stated all three 452 px below the fields. |
| The trim fields' maximum is the loaded file | `max` was 600000 for every sample: 600000 on a 2.5 s file was accepted and silently stored as 2500, and a start past the end reported its error under *End*, a field the user had not touched. `max` is now the sample's own length and the guard reports on the field that was typed into. |
| A gain in dB keeps a decimal | Whole decibels collapsed 9 of the 30 settable gains onto a neighbour: 0.95 and 1.05 both announced 「0 dB」, and 1.2 / 1.25 / 1.3 all 「+2 dB」. One decimal gives 30 distinct announcements for 30 values (asserted in `padDefaults.test.ts`). |
| A length past a minute keeps its tenths | `m:ss` floored the seconds, so 60.4 s and 60.9 s both read 「1:00」 and 61.5 s read 「1:01」. The form is now `1:00.4` / `1:01.5`; below a minute the two-decimal seconds are unchanged. |
| The tempo field shows its error while it has focus | Typing 19 over a playing pattern left 「19」 in the field, the sequencer at 120, and no error until blur: the number on screen was not the number playing. `applyLiveBpm` now marks the field invalid on the same keystroke, so 「BPM は 20〜300 の範囲で入力してください。」 is present before the field is left. |
| The pad editor can move between pads | The drawer covers the pad surface and a click behind the scrim selects nothing, so comparing two pads' tunings cost three interactions per pad. The panel header gained 「前のパッド」/「次のパッド」 (measured: selected pad 0 → 1 without closing the drawer). |
| A pad with no sample says nothing about level | Its accessible name carried 「−6 dB」 — a reading of a leftover setting with no sound to apply to. Level is reported only when a sample is assigned. Clearing a pad whose tuning is not at its defaults now also says 「サンプルを解除しました。音作り N 項目は残しています。…」. |
| `bun run typecheck` was checking nothing | `tsc --noEmit` against a solution-style `tsconfig.json` (`"files": []`, only `references`) type-checks no project at all — it exited 0 on a file that used a block-scoped variable from outside its scope, which `tsc -b` rejects. The script is now `tsc -b`, and the errors it had been hiding are fixed. Until now `build` was the only command actually type-checking. |

Measured after the change (production build, Service Worker blocked, 16 sizes x
light/dark = 32 configurations): 16 pads, 256 cells, document height = viewport,
0 px horizontal overflow, 0 clipped labels, 0 console errors; and with the drawer
open on the pad parameters, 0 px horizontal overflow, both stepping buttons
present and 6 number fields. A dormant cell resolves `--step-bar` to
`--md-sys-color-outline` (`rgb(121, 116, 126)` in the light theme).


## Evaluation round 25 (2026-12-13): the verbs, the only copy, and coming back

Three lenses, none used before: what a musician can *do* to existing material,
where the only copy of that material lives, and what the app remembers when the
tab comes back. The first two converged on the same shape — a surface that can
read a value but cannot transfer it, and a backup path that can write a file the
app itself refuses.

| Decision | Why, and what it measured |
|---|---|
| A pad's whole sound is one copy away | Eight values (sample, gain, pan, pitch, start, end, choke, one-shot) lived in a drawer that covers the grid; moving a sound cost 40 gestures in the same bank and 43 across banks, reading six numbers from a panel that hides its own source. `packPadSound`/`resolvePadSound` in `src/utils/padSound.ts`, a session clipboard in the store, `Ctrl+C`/`Ctrl+V` on the pad surface, and copy/paste buttons in the sample panel. Measured end to end: pad A5 (empty) after paste has A1's sample and all seven values, the snackbar names both pads, and 元に戻す restores `sampleId: null`. |
| A paste writes `undefined`, it does not omit it | The first version merged `{...existing, ...patch}`, so pasting an *empty* pad onto a full one kept the old sample and the undo of a paste onto an empty pad left the pasted sample behind. The patch now always carries `sampleId`, explicitly undefined when the source has none. Measured after the fix: A1 full → 空パッドを貼り付け → A1 `sampleId: null`; A5 paste → undo → A5 `sampleId: null`. |
| Export cannot write a bundle the importer rejects | A pad pointing at a sample row that no longer exists was written verbatim, so the bundle exported cleanly (3.55 MB, snackbar 書き出しました) and then failed to import with 「存在しないサンプルへの参照があります」 — a backup that only fails on the day it is the only copy. Export now empties those pad references and counts them: 「…1 件のパッドは参照先のサンプルが見つからないため、空として書き出しました」. Measured: the same bundle now imports, and the exported pad has no `sampleId`. |
| A damaged profile explains its failed export | A missing sample blob threw `new Error(names)`; the banner replaced it with 「プロジェクトを書き出せませんでした。」 and the names went to the console. It now throws `LocalizedError("error.samples.export", {count, names, remaining})`, the same message the engine already used when it could not load the file. Measured: 「書き出しに必要なサンプルデータが 1 件ありません：tone-a.wav。」 |
| A saved project that is gone opens nothing | `chooseProjectId` fell back to `projectIds[0]`, so a stale or foreign `currentProjectId` opened *another* project and stored that choice — the musician landed in a different take with no word, and it survived relaunches. Only a saved id can open a project now; an explicit request that no longer resolves (the delete flow) still moves on. Measured: bogus id → empty stage, 「前回開いていたプロジェクトが見つからないため…」, `currentProjectId` cleared, 0 pads; a second reload stays empty. |
| An empty stage knows whether there is anything to open | With auto-open gone, "Create or import a project" was shown to someone who already had one. The empty state now reads 「このブラウザに N 件のプロジェクトが保存されています。一覧から開いてください。」 and offers 「プロジェクトを開く」 in the tonal variant. Measured: the button opens the drawer, choosing the project restores 16 pads and persists its id. |
| A tempo you can hear is a tempo that is saved | Only blur wrote `project.bpm`; typing 96 over a playing pattern ran the sequencer at 96 and reopened at 120. `applyLiveBpm` now debounces a 450 ms write of the same parsed value. Measured: 96 in IndexedDB 900 ms after the keystroke with the field still focused, and 96 in the field after a reload. |
| The drawer's four panels are not on the critical path | `App.tsx` imported the sample editor, MIDI, sync and preferences (and through them the PocketBase SDK and the import pipeline) statically, and mounted them under a closed drawer. They are `lazy()` and mount on the first open, prefetched on idle; the sync state moved from the stage to the only panel that shows it. Measured: main chunk 246 201 → 240 568 B gzip, four chunks totalling 11.0 KB gzip; with 1 800 ms of latency the drawer shows 「設定を読み込み中」 and then all five panels, with 0 console errors. |

Measured after the change (production build, Service Worker blocked, 16 sizes x
light/dark = 32 configurations): 16 pads, 256 cells, 0 px horizontal overflow,
0 clipped labels, 0 console errors. 30 of 32 hold document height = viewport;
320 x 568 is 779 px because a pad keeps its 104 px minimum below 560 px width to
show its sample name and MIDI note — unchanged from round 24 and below the
390 x 844 size the project supports.

## Evaluation round 26 (2026-12-13): the grid's verbs, the controller, and the clock

Three lenses, none used before: what it costs to program a pattern that is not
uniform, what a MIDI controller can do that a finger cannot (and the reverse),
and where the screen says "now". All three found the same class of fault: a
surface that states something the engine does not do.

| Decision | Why, and what it measured |
|---|---|
| Stop stops | `stop()` released only gated voices, and all 64 default pads are one-shot, so the 100 ms lookahead already handed to the worklet played on. Measured before: clicking stop with hits on steps 1/5/9/13 still produced RMS bursts +74.7/+74.6/+85.3 ms later, up to ~+117 ms, while the playhead had gone. A `cancelScheduled` message now drops queued-but-unstarted voices (worklet) and stops queued sources (fallback); transport hits carry `scheduled: true` so a pad held by a finger or the controller is never cut. Measured after: `cancelScheduled` on the port within the click, 0 lit cells. |
| A tempo change retimes the queue instead of contradicting it | Audio already queued cannot be retimed: at 120 → 240 BPM the next step was 65 ms out at the old spacing and arrived −19.7 to −70.5 ms early, once *before* the previous step. `setBpm` now posts `cancelScheduled` with `releaseSounding: false` — the step that is sounding keeps ringing — and re-anchors the grid at the current step, so the new spacing starts at the next one. Measured: `cancelScheduled:keep` on the port, BPM field 200, no reordering. |
| The playhead starts with the sound, not 60 ms before it | `start()` published `position: 0` while the preroll was still running, so step 1 lit 60.0 ms before the first scheduled hit on every start. It publishes `-1` and the frame loop keeps it there while `elapsed < 0`. Measured: 0 lit cells at +0 and +40 ms, 16 at +160 ms. |
| One press takes back one step, and one key takes back the last edit | A hit was one stray click from gone with no way back, while clearing the whole pattern offered undo — the asymmetry was the defect. `writeStep` records every cell it replaces, `undoEdit()` restores or deletes them in one step, `Ctrl+Z`/`Cmd+Z` is bound on the stage (form fields and dialogs excluded), and taking a hit away now raises 「パッド 13 のステップ 8 を消しました」 with 元に戻す. Measured: cell removed → snackbar action restores `aria-selected` true; a painted run of 4 → one `Ctrl+Z` → 0. |
| Dragging paints a run | Filling eight steps was eight presses and clearing eight was eight more; a 4-cell drag did nothing. A mouse drag now paints the state of the cell it started from, and the whole run is one undo. Touch still scrolls: the same drag on a phone must reach step 16. Measured: 4 cells in one gesture (was 8 presses), status 「4 ヒット」, one `Ctrl+Z` back to 0, and a plain click still adds *and* removes (the paint only starts when the pointer reaches a second cell). |
| Shift makes a step louder; it no longer makes it quieter | Shift cycled upward and wrapped, so on a full hit it wrote 25 % — "make this louder" destroyed the accent. The cycle is gone: Shift raises one level and stops at 100 %, Alt lowers one level and stops at 25 %, and an empty cell takes the end the key is heading for. Each cell also carries the strength in its `title` and its accessible name, because 13/16/19/24 px of fill in a 24 px cell were three pixels apart and unreadable. Measured: 100 % → Shift ×4 → 100 %, Alt → 75 %, `Ctrl+Z` → 100 %. |
| The controller works before the drawer has ever been opened | The note handler lived inside the drawer's MIDI panel, which mounts on first open, so a reload left pads labelled 「MIDI 36」 with nothing subscribed and no word about it. Handling moved to `useMidiInput` at the project level; the drawer keeps configuration. The app bar now offers 「MIDI を有効化」 as an icon button whenever access has not been granted this session, at 0 px of document height (measured: identical `scrollHeight` with the button hidden). Measured: listener 0 → 1 from the app bar with the drawer never opened. |
| A silent pad says why, once, on every input path | A MIDI hit on a pad with no sample recorded a step that nobody could hear, which then started sounding on its own when a sample was assigned; a finger press refused to record and explained itself. The guard is now in `triggerPad`, where both paths meet, and the explanation is offered once per pad — the recurring notice covered the bottom row of the step grid for the whole of a session on a new project. Measured: MIDI note 37 while recording → 0 events, 「パッド A1 にはサンプルがないため、コントローラからは音が出ません」. |
| Learning a note names the pad that loses it | Learning a note another pad owned cleared that pad's `midiNote` silently, so a hardware pad that worked yesterday simply stopped. The learn path now reports 「ノート 36 はパッド A1 が使っていたため、そのパッドから外れました」. |
| Recording is a mode you can see | Arming changed 2 463 px of 1 296 000 and nothing on the pad surface, and the status line still said 「再生中」. The status line now reads 「録音中」 (or 「再生中」 when not), the sticky bar carries a 3 px rule and the stage a ring while armed (dashed when armed-but-stopped), and `html[data-recording]` carries the state. Measured: `data-recording="armed"` → dashed 3 px `rgb(179,38,30)`; while playing 「録音中 · ノートは最寄りのステップにクオンタイズ」. |
| The pattern pane fits a phone | `max-height: none` in the pane layout let the card grow to 903 px: on 390 × 844 the document reached 1 056 px and the page scrolled under a finger that was programming a step. The grid keeps its 32 px rows and scrolls inside the card. Measured: 390 × 844 → 844 px (scroll 388), 768 × 1024 → 1 024, 660 × 700 → 700, 360 × 640 → 640, 844 × 390 → 390. |

Measured after the change (production build, Service Worker blocked, 18 sizes ×
light/dark = 36 configurations): 16 pads, 256 cells, 0 px horizontal overflow,
0 clipped labels, 0 console errors. The pattern pane now holds document height =
viewport at every size; four sizes are taller in the *pad* pane (320 × 568 = 779,
360 × 640 = 735, 660 × 700 = 798, 900 × 600 = 656) because a pad keeps a 104 px
minimum to show its sample name and MIDI note below 560 px width — 320 × 568 is
unchanged from round 24 and all four are below or beside the 390 × 844 size the
project supports.

## Evaluation round 27 (2026-12-13): many doors, a dropped file, and what a week leaves behind

Three lenses that had never been used: **one action, many doors** (15 actions had
two or more entry points, 8 of them disagreed), **file intake** (72 synthetic drops
over four targets produced zero feedback and zero prevented defaults), and
**accumulated residue** (5 import/clear cycles left 5 292 264 B of samples no pad
referenced — 100 % of the project's audio, with no screen reporting a byte).

| Decision | Why |
| --- | --- |
| One tempo control, rendered in two places | The app bar field persisted 450 ms after typing; the phone's field in the pattern card persisted only on blur. Typing 96 at 390 px left the field reading 96, the transport playing 96, and IndexedDB still holding 120 — a reload put the project back. `TempoField` now owns the draft, the debounce, the range, the Enter commit and the flush on unmount (a resize moves it between the two surfaces). Measured: 390 × 844, typed 96 → stored 96 before reload → field and store 96 after reload. |
| The empty stage owns the file input it opens | `ProjectEditor` reached for `document.getElementById("project-import")`, an input inside the lazily-mounted drawer. On a fresh profile the button did nothing at all: no picker, no error, no notice, and it started working only after the gear had been opened once. `ProjectImportButton` renders the button and its own input, and both the empty stage and the settings panel use it. Measured: input present on first load, picker opens, a real bundle opens with 16 pads and the live region announces it. |
| A drop is an intake, not a browser navigation | No `dragover` was prevented anywhere: 72 drops over a pad, the pad grid, the sample panel and the body produced zero notices, zero rows and `defaultPrevented=false`, so the browser's default — open the file and leave the app — was still armed. `useFileDrop` prevents the default, paints a `ドロップして読み込む` overlay, reads audio onto the **pad under the pointer**, imports a bundle as a new project, and names a file it cannot read. Measured: overlay visible with 0 px of layout shift, `.wav` → sample row + `A1` assigned + 「kick.wav」を読み込みました, `.txt` → named error, bundle → 1 → 2 projects, empty stage → 「先にプロジェクトを作成するか開いてから…」 with the default prevented. |
| A dropped file and a picked file speak the same sentence | First fix of the drop path replaced a pad's sample and said only 「読み込みました」, while the picker said 「入れ替えました」 and offered undo — the same split the lens had just reported, reintroduced by me. `buildImportNotice` now decides the sentence for both doors. Measured: drop onto a pad holding `kick.wav` → 「「snare.wav」を読み込み、パッド A1 の「kick.wav」と入れ替えました」, undo → `kick.wav`. |
| The same bytes are the same sample | The SHA-256 was stored and never read, so a five-cycle import/clear routine left five copies of one file (882 044 B each). `findSampleByHash` is consulted before an import; a repeat becomes an assignment and says so. Measured: two imports of `kick.wav` → 1 sample row, 「既にあるため、そのまま使います」. |
| Any sample can be deleted, and the panel says what is stored | Deletion lived inside the assigned-sample card, so a file no pad pointed at was unreachable: 68.7 % of the project's bytes after one clear, 100 % after five. The sample panel now carries an inventory (`サンプル在庫: N 件 · size · 未使用 M 件`) listing every row with duration, size and the pads that play it, each with its own delete. An unused sample is deleted directly and reports the bytes freed; a used one keeps the confirm that names pads and steps. Measured: 1 orphan → summary 「未使用 1 件」 → delete → 0 samples, 26 504 B freed, 「25.9 KB 空けました」. |
| Storage stops being prose | `estimate()` was never called and a refused `persist()` looked exactly like a granted one. `設定とデータ` now shows `使用量 164.0 KB / 上限 7.00 GB`, the browser's persistence answer, and a request button when it has not been granted. Measured against `estimate().usage = 167 936 B` and `persisted: false`. |
| Clearing a pad is a reported, reversible edit | 「サンプルを解除」 changed eight values with no notice and no way back, while 「サンプルを削除」 32 px away asked first — the two doors looked alike and behaved differently. The clear now says what it kept and carries `元に戻す`. |
| One key, one action | `Ctrl+Z` also played pad 13: the pad shortcuts checked `event.code` and ignored the modifier. They now return for Ctrl/Meta/Alt on keydown (keyup deliberately still releases), and `undoEdit()` falls back to the pattern a clear removed, so the one key that takes something back works after the one action that loses the most. Measured: 3 hits → clear → 0 → `Ctrl+Z` → 3, 0 pad flashes. |
| The controller's refusal is a state | After a refused permission the app bar still read 「MIDI を有効化（コントローラはまだ接続されていません）」 and stayed pressable while the panel said permission was denied. The bar now shows the refusal (「MIDI の使用が許可されていません。設定を開いて確認します」) and its press leads to the panel that explains it. Measured with a rejecting `requestMIDIAccess`. |
| An armed transport is not a recording one | After ■ the arm survived and the record button still said 「録音を停止」 on a stopped transport. The label now distinguishes armed-idle (「録音待機を解除」) from recording. The arm itself stays, because the status line and the stage ring describe it. |

Measured after the change (production build, Service Worker blocked, 18 sizes ×
light/dark = 36 configurations): 16 pads, 256 cells, 0 px horizontal overflow,
0 clipped labels, 0 console errors, the storage line present in every
configuration, six drawer panels, and Escape returning focus to 「設定とデータ」.
Entry chunk 1 023.82 kB / 248.07 kB gzip (round 26: 1 010.28 / 244.40) with the
bundle parser split into its own 7.44 kB chunk and the intake pipeline loaded on
demand from the drop handler.

## Intake affordance follow-up (2026-12-13): show the pad the sentence names

Round 27 taught the app to accept a drop and wrote a sentence about it —
「音声はポインタの下のパッドへ」 — while the picture showed no pad. Looking at the
round-27 screenshots to answer "how did the UI change turn out" found the gap, and
measuring the error state found a second one: the banner that reserves its own
space lengthened the document.

| Decision | Why |
| --- | --- |
| The drop overlay outlines the pad it will fill and names it | The scrim dimmed every pad by 40 % and the card sat in the middle of the pattern grid, so nothing on screen answered "which pad". `useFileDrop` now follows `elementFromPoint` and reports the pad under the pointer; `DropOverlay` draws a 3 px primary outline with a 28 % halo at that pad's measured box, above the scrim, and the card reads 「パッド A6 に読み込む」 with 「離すとこのパッドの音を置き換えます · 元に戻せます」. Measured: for all 16 pads at 390 × 844, 844 × 390, 768 × 1024 and 1 280 × 900 the outline hit-tests back to the same pad (64/64); the outline box equals the pad box exactly (390 × 844: 116, 430, 77 × 104; 1 280 × 900: 33, 431.5, 84.5 square); over the pattern grid the outline disappears and the title reverts to 「ドロップして読み込む」. A real 300 ms WAV dropped on the sixth pad still landed: `A6 = drop-test.wav`, 「「drop-test.wav」を読み込みました」, document 900 px. |
| The card takes the half of the screen the pad is not in | Centred, a 140 px card covered the middle two pad rows at 390 × 844 — it hid the outline it had just added. `dropCardAnchor` (unit-tested) puts the card at the far edge, and the top edge starts below the app bar so the card never sits on the bar. Below 560 px of height the card drops its hint line (140 → 89 px); at 844 × 390 the card and the 35 px outline overlapped by 6 px before this and by 0 after (19 px clear). Measured overlap between card and target outline: 0 px² in all 64 pad/viewport combinations, with both anchors used wherever pads occupy both halves. |
| An error banner takes its space from the stage, not from the page | The banner is deliberately in flow — round 3 chose that over overlaying the field that failed — but reserving it lengthened the document: 390 × 844 → 861, 1 280 × 900 → 957, so the pattern card's bottom left the screen and the page scrolled. While an error is shown the shell keeps `100dvh` and `.app-body` becomes the scroll container. Measured with an unreadable drop at five sizes: document = viewport at 390 × 844 (844), 768 × 1024 (1 024), 1 280 × 900 (900), 844 × 390 (390) and 360 × 640 (640); the body scrolls internally (390 × 844: 653 / 670; 1 280 × 900: 737 / 793), the 40 px dismiss button stays in view, and the last pad is reachable after one scroll. Dismissing restores the previous model, including the unchanged 779 px at 320 × 568. |

## Stage breakpoint (2026-12-13): the pattern was missing on a 1 280 px window

Reported from a real window: a lone 396 px pad card at the left, the pane switch
above it, and the right two thirds of the screen empty. The pattern was not
below the fold — it was `display: none`.

| Decision | Why |
| --- | --- |
| The two-pane stage starts at 1 024 px, not 1 280 | 1 280 was chosen when the sample card still shared the stage and needed a second column. Once that moved to the drawer the threshold guarded nothing, but any window a scrollbar or 150 % scaling pulls below 1 280 — a 1 280 px window reports 1 265 with a scrollbar, a 1 920 × 1 080 screen at 150 % reports 1 280 and any DevTools panel drops it again — hid the whole pattern behind a switch and left a 396 px card beside 870 px of nothing. Measured at 1 279 × 761: switch `flex`, `.sequence-panel` `display: none`, stage columns `396px 835px`, document 761 px with 835 px of it empty. |
| The narrow band gives the steps a 24 px floor and its own row height | 396 px of pads leave 580 px of pattern at 1 024 px: 26 px cells after the 64 px label gutter, all sixteen visible with no horizontal scroll (measured 26 × 24 px). The row formula keeps subtracting 400 px in this band instead of 350 px, because the status line wraps to two lines below ~1 130 px and the card starts at 247 px rather than 224 px: at 1 024 × 768 the old constant left the document 19 px taller than the window (787 vs 768). |
| One pane at a time still owns its width | Between 900 px and 1 023 px the stage is one column and the pad card is centred at its usual 396 px, instead of sitting at the left of a 900 px row with 470 px of nothing beside it. The card keeps 396 px rather than growing, so the pads keep their 85 px and a 600 px-tall window does not get a taller card than before. |

| A pad with no MIDI note fits its own line | 「MIDI 未設定」 measures 65 px against the 59 px content box of an 85 px pad: it wrapped to a second line the pad's overflow cut in half, leaving a row of dots under `1`. The label is 「MIDI なし」 (48 px) and `.pad-note` now ellipsises instead of wrapping if a longer translation arrives. Measured at 85 px and 77 px pads: 48 and 44 px inside 59 px. |

Measured after the change (production build, Service Worker blocked, 21 sizes ×
light/dark = 42 configurations, including 844 × 390, 1 024 × 560 and 1 280 × 600):
0 problems. From 1 024 px up the switch is hidden, both panels are visible, the
step cells are at least 24 × 24 px, and the document equals the viewport at
1 024 × 768, 1 024 × 560, 1 100 × 800, 1 200 × 800, 1 265 × 740, 1 279 × 761,
1 280 × 600, 1 280 × 800, 1 366 × 768, 1 440 × 900, 1 920 × 1 080 and
2 560 × 1 440. Below 1 024 px the switch is shown and exactly one panel is
visible. The four single-pane sizes that were already taller than the window
(320 × 568 = 779, 360 × 640 = 735, 600 × 600 = 798, 900 × 600 = 656) are
unchanged.

## Microphone capture (2026-12-13)

A sampler that can only read files is not a sampler on a desk with a microphone
on it. The capture lives in the sample panel, next to `サンプルを読み込む`,
because it produces the same thing those buttons do — a sample in the library —
and the third door must not describe its result differently from the other two:
it reuses `intakeSampleFile`, `assignSampleToPad`, and `buildImportNotice`, so a
take that lands on an occupied pad says the previous sound was replaced and
offers `元に戻す`.

Decisions:

- **The device is a setting, not a per-take question.** `UserSettings` remembers
  `micDeviceId`; the picker sits above the button instead of inside a browser
  dialog. `既定のマイク` is always the first option, because that is what an
  unconfigured browser does anyway.
- **Processing off.** `echoCancellation`, `noiseSuppression`, and
  `autoGainControl` are disabled: they subtract the content of a hi-hat and
  flatten the dynamics of a drum take. The cost is that room noise stays, which
  is the right trade for a sampler.
- **The take is a WAV.** MediaRecorder's WebM/Opus (MP4/AAC on Safari) is decoded
  in an `OfflineAudioContext` and re-encoded as 16-bit PCM, so the library never
  holds a container the trim, export, and worklet paths were not checked against.
- **30 s per take, 50 ms minimum.** The first keeps a forgotten recording from
  becoming a quota problem; the second turns a stray tap into
  `録音が短すぎるため保存しませんでした` instead of an unplayable 8 ms file.
- **A vanished device falls back and says so.** `planMicStart` only abandons a
  saved id once the browser is naming real devices; before permission,
  `enumerateDevices` reports one input with an empty id, and throwing away a
  working choice there would make the setting look broken on every fresh session.
- **Closing the drawer mid-take files the take.** The audio belongs to the user,
  so an unmounting panel stops the recorder and finishes the import instead of
  discarding it.

Measured on the production build with Chromium's fake capture device (26 checks,
no failures): the chosen id reaches `getUserMedia` as `{ exact: 'mic-usb' }` with
all three processing switches false; a 1.38 s take stores 243 472 B of RIFF/WAVE
and reports 1 380 ms; the pad reads `マイク 1.wav`; a reload keeps the chosen
input; a forced `OverconstrainedError` falls back to the default, clears the
preference, and still stores `マイク 2.wav`; the stored file decodes in the
engine with no error banner; 390 × 844 and 320 × 568 keep their document size
(the latter still 779 px tall, as before this feature).

A failure is stated where it happens rather than in the app banner: measured
with `NotAllowedError`, the app banner was hit-tested *under* the drawer
container, so a refused permission would have been invisible in the very panel
that caused it. The microphone block now carries its own `role="alert"` line
(268 × 69 px at 390 px, on top, cleared on the next attempt), and the banner
stays for failures raised when the panel is gone — the take that finishes after
the drawer closes.

## Select focus (2026-12-13): the ring framed an empty row

Reported from a screenshot of the open microphone picker: a double frame around
a blank band. Measured on the production build, the form-field host was 83.2 px
tall around a 56 px outlined container — the component reserves a 27.2 px
subscript row even when a select has no hint or error — and
`.select-field:focus-within` outlined the host, so the ring sat 27 px below the
field's own bottom border and enclosed nothing.

A select now sets `hide-subscript="always"` (no select in this app carries a
hint, an error, or a validation message), so the host ends where the field does.
The custom ring is gone: the component already turns the field's own 1 px
outline into a 2 px primary border on focus — measured 5.8:1 in light and 10.0:1
in dark against the drawer card, with hover the same 2 px in
`on-surface-variant` (4.1:1 / 5.4:1) — which is the Material state and matches
every text field. Forced colours discard that colour change, so there the host
takes a 3 px `Highlight` ring; it now hugs the 56 px field.

Measured: the drawer's three selects are 56 px each (content 3 092 px, 82 px
shorter than with the reserved row); 320 × 568, 360 × 640, 390 × 844,
408 × 844, 414 × 896, 532 × 900, 768 × 900 and 1 280 × 900 keep 0 px horizontal
overflow with the field equal to the card's content width; `Tab` reaches
入力マイク and paints the 2 px border; a take still lands on the selected pad as
`マイク 1.wav` with no console errors.

## Permission at the picker (2026-12-13): ask where the choice is

Reported: the browser asked for the microphone when `マイクから録音` was pressed.
That is the wrong moment — before the origin holds permission,
`enumerateDevices` returns no names, so the picker cannot offer a second
microphone and the question that matters ("which input?") is unanswerable until
the record button is pressed for another reason entirely.

Decisions:

- **The picker asks.** `SelectField` gained `onOpen`, fired from a primary
  pointer down and from the keys that open a closed native select (`Enter`,
  `Space`, `ArrowDown`, `ArrowUp`). Tab, typing, and Escape do not ask: passing
  through the drawer must not raise a permission prompt.
- **The question is one stream, released at once.** `requestMicPermission`
  opens the default input with the same processing switches as a take and stops
  its tracks immediately, so asking never leaves the system's recording
  indicator on. The record button keeps its own attempt for anyone who never
  touches the picker.
- **Asked once, and never into a wall.** `micPermissionState` reads the
  Permissions API structurally (Safari has no `microphone` entry, so a miss is
  `unknown`, not `denied`). The probe runs only while the state is not `granted`
  or `denied` and no input has a name. A refusal is remembered: the panel shows
  `このサイトのマイクがブロックされています…` instead of reopening a prompt the
  browser will not show again.
- **After a grant the names are read again.** The answer is what makes labels
  readable, so the list is refreshed and the status line says `マイクを使えます。`
- **A failed question is not a lost take.** `micOpenErrorKey` maps an unnamed
  capture failure to `マイクを開けませんでした…`; `micErrorKey` keeps
  `録音を保存できませんでした` for the save path, where something really was
  recorded.

Measured on the production build with real Chrome and its fake capture device,
permission granted through CDP after mount (12 checks, no failures): at mount
the Permissions API said `prompt`, the picker held `既定のマイク` alone, and the
hint said that choosing asks; clicking the picker produced exactly one
`getUserMedia` (no `deviceId`, all three switches false) *before any record
click*, which resolved; the options then read `既定のマイク`,
`Fake Default Audio Input`, `Fake Audio Input 1`, `Fake Audio Input 2`; the
status read `マイクを使えます。`; `ArrowDown` on the focused picker asked the
same way; the record button still stored `マイク 1.wav` (two `getUserMedia`
calls in total); a refusal at 532 px showed the permission sentence inside the
panel (294 × 69 px, hit-tested on top, no duplicate blocked line); 390 and
532 px kept 0 px horizontal overflow with a 56 px field.

Not provable here: whether Chrome's permission bubble closes the native menu that
was open. The next open shows the names either way; a real profile is the check.

## A panel that could not hear its own answers

Reported from a screenshot of the open drawer: `入力マイク` offered `既定のマイク`
alone, and pressing `マイクから録音` left `マイクを準備しています…` on screen with the
button greyed out for as long as the panel stayed open.

Three symptoms, one cause. The unmount effect is the only place that owned the
"am I still attached?" flag, so it could only ever set it to `false`. React 19's
StrictMode runs that cleanup once immediately after mount and sets the effect up
again, which left the flag at `false` for the life of the panel: the microphone
opened, the panel decided it had been unmounted, released the stream, and returned
before touching the phase. Everything the browser answered was dropped in the same
way — the phase stayed at `準備しています`, the picker never learned the names that
permission had just made readable, and the hint kept asking for a permission the
origin already held. A second defect sat underneath: `release()` walked away from
the recorder's promise, so any released take surfaced as an unhandled rejection
and, through the app's error boundary path, as `録音を保存できませんでした。`

Decisions:

- **Attachment is re-established, not assumed.** The flag is set inside the effect
  body, so every setup — including StrictMode's second one — starts attached.
  Production never runs that extra cleanup, which is exactly why the same code
  appeared to work in a built bundle and deadlocked in the dev server the app is
  usually run from.
- **A released take is not an app error.** `startMicCapture` marks its completion
  promise as observed and still hands the same rejection to `stop()`. Closing the
  drawer, or losing the race with the permission prompt, no longer prints a save
  failure for a take that was never stopped.
- **A refusal is read, not guessed.** `noteRefusal` asks the Permissions API
  afterwards, because dismissing the prompt and blocking the origin both arrive as
  `NotAllowedError` and need opposite sentences. Guessing "blocked" on a dismissal
  also disabled the picker's own question for the rest of the session.
- **Permission is followed.** `watchMicPermission` subscribes to the
  `PermissionStatus` `change` event. A grant given from the address bar's icon
  re-reads the inputs and retires the hint without the user touching the picker;
  before this, the list stayed at `既定のマイク` until the picker was opened again.
- **A request nobody can see is said out loud.** After 8 s of `準備しています` or
  `許可をたずねています` the panel adds `いつもより時間がかかっています。ブラウザの
  許可の確認が出ていないか、アドレスバーのマイクのアイコンを確認してください。` The
  request is not cancelled — a prompt answered late still records — but a disabled
  button with no explanation is no longer the only thing on screen.

Measured: 24 browser checks on the dev server and 24 on the production build, all
passing. At 390 × 844 and 532 × 900, pressing record reached `録音中 2 / 30 秒`,
stopping returned to `1回の上限は 30 秒です。`, and the take landed on pad A1 as
`マイク 1.wav`; with `getUserMedia` replaced by a promise that never settles, the
advice line appeared only after 8 s, the drawer still closed, and the console
stayed empty; with `enumerateDevices` returning unnamed inputs, the picker held
`既定のマイク`, and one `change` event after a grant turned it into
`既定のマイク`, `Fake Audio Input 1`, `Fake Audio Input 2` and removed the hint.
Five unit tests cover the capture lifecycle and the permission subscription; the
release-path test fails if the observed-promise line is removed.

Not provable here: a real browser's permission bubble, a real grant from the
address bar's icon, and whether a dismissed prompt re-prompts on the next open.

## The waveform (2026-12-13): seeing that the input arrived

Reported: 「録音出来ているか不安なので波形を表示するようにできる？」 A take is invisible, and
every microphone failure — muted input, the wrong device, a cable in the wrong
socket — looks exactly like a quiet room until the pad is played back.

Decisions:

- **Two strips, one shape.** While a take runs the strip is drawn from the open
  stream (`createMicMeter`, an `AnalyserNode`); once the take is filed the same
  strip is drawn from the decoded samples of the file that was written
  (`decodeMicRecording` → `peakBuckets`). The second is not a replay of the first:
  it is the audio the pad will play, so a save that wrote nothing cannot draw a
  convincing line.
- **A meter with its own context.** `src/services/micMeter.ts` opens an
  `AudioContext` when the take starts and closes it when the take ends. It cannot
  borrow the playback engine: a microphone has to be recordable before
  `オーディオを開始`, and the engine's context must never exist without that gesture.
  Metering is optional — a browser that refuses the extra context still records;
  the strip simply does not appear.
- **Peaks, not averages.** One peak per column. Averaging turns a single drum hit
  into a 2 % line; the loudest sample in each window keeps the hit.
- **The baseline is the empty state.** A silent take draws the centre line instead
  of an empty box, so "no audio" and "not drawn yet" cannot be confused.
- **Silence is named while it can still be fixed.** Two seconds without a level
  above −40 dBFS shows `音が入っていません。…` under the timer, and the sentence stays
  after the save. The take is still filed: refusing it would delete the user's own
  recording on a guess about the room.
- **The caption names the file, the pad, and the length.**
  `マイク 1.wav をパッド A1 に置きました（3.48s）。` The strip proves a shape arrived;
  the line says where it went.
- **The colour is the element's own `color`.** `.mic-waveform` takes
  `--md-sys-color-primary` and the canvas reads the computed value once per
  drawing session; no hex and no per-frame style read.

Measured on the production build with real Chrome and its fake capture device
(22 checks, no failures): no canvas exists before a take; one `getUserMedia`
produced the live strip labelled `入力中の波形` at 294 × 56 px with 294 columns and
bars 1–52 px tall whose ink changed between frames (1 059 → 1 677 px); stopping
replaced it with `マイク 1.wav の波形` drawn from the saved bytes (ink 2 226 px) and
the caption `マイク 1.wav をパッド A1 に置きました（3.48s）。` The take reached the pad
row as `マイク 1.wav`. With 12 s of silence through
`--use-file-for-fake-audio-capture` (10 checks, no failures): no warning at 1.2 s,
`音が入っていません。…` at 3.7 s, the strip drew the baseline alone (294 px of ink,
tallest column 1 px), the take was still filed (`…（4.14s）`) and the sentence
stayed. 532 → 390 px redrew the saved strip at 268 px with 0 px document overflow
and no console error. Five unit tests cover the peaks, the scrolling envelope,
the dB floor, and the meter's lifecycle.

Not provable here: a real microphone's level and a real headset mute switch.

## Two buttons called recording (2026-12-13)

Asked: 「右上の丸い録音ボタンとサイドメニュー内のマイクから録音って何が違うの？」

They are different verbs that had the same Japanese name. The app bar's round
button is **step recording**: while the transport plays and Record is armed, pad
hits are quantized into the 16-step pattern. The drawer's button is **audio
intake**: it captures the microphone into a WAV and assigns it to the selected
pad, exactly like an imported file. Both are "recording" and neither is the
other.

- `sequencer.record` now reads `ステップ録音` / `Step record`, and the state words
  followed: `ステップ録音中`, `ステップ録音待機`, `ステップ録音を停止`,
  `ステップ録音の待機を解除`. The app bar's accessible name and tooltip say which
  verb the round button is in every state. The visible pattern-card button never
  renders in the stage layout (the transport lives in the app bar), so no layout
  width changed.
- The microphone panel ends with
  `右上の録音ボタンは、パッドを叩いてパターンに記録するステップ録音です。マイクは使いません。`
  next to the take's own explanation, because the two controls are visible at
  the same time and one of them is what the user is about to press.
- Measured: the app bar's `m3e-icon-button` carries `aria-label` and `title`
  `ステップ録音` at rest; armed at 390 px the button read
  `ステップ録音の待機を解除` and the pattern status line read
  `再生すると録音します · 1小節（16分音符） · バンク A · 0 ヒット`, with 0 px document
  overflow at 390 and 1 280 px and no console error.

## A title that fits the bar it is in (2026-12-13)

Asked: 「オーディ…などのUI上の文言が途切れているところを減らして」

The app bar's `title` slot measures 118 px at 390 px and 88 px at 360 px — the
transport takes the rest of the bar. A project named 「オーディオ素材の…」
therefore rendered as `オーディ…`, and at 320 px the 48 px slot clipped even
`WebMPC` to `We…`. The name is user data, so no copy change could shorten it.

- Below 1 024 px — where the stage already shows one pane at a time — the bar
  carries the product name instead (`WebMPC` at title-medium, 67 px, hidden
  below 360 px where 48 px is two characters) and the project name becomes the
  stage's `h1`, in the row that holds the パッド/パターン switch. `flex: 1 1 0`
  on the name and `flex: 0 0 auto` on the switch keep the switch at 163 × 40 px
  and the row at 40 px for a one-line name, 51 px for two. The visible 「表示」
  caption is gone; the switch keeps its accessible name through `aria-label`.
- From 1 024 px up the name stays in the bar, where the slot is 500 px or more
  and a 19-character Japanese name fits (measured 0 px overflow at 1 024,
  1 280 and 1 536 px).
- The pattern pane's scroll bound gained the 11 px a two-line header costs
  (456 → 467 px), so 390 × 844 still measures exactly 844 px in both panes.
- The drawer's project row trimmed its 8/16/8 px item spaces to 4/8/4 below
  420 px: the name measured 70 → 110 px at a 360 px drawer (four to eight
  characters a line) with every 48 px target intact.

Measured on the production build in real Chrome, blocking the Service Worker:
the name box is 183 × 51 px at 390, 153 × 51 at 360, 561 × 26 at 768 and
1 024 px reports the bar title alone (`新しいプロジェクト`, 0 px overflow); the
switch never stacks; document height equals the viewport at 390 × 844 (844) and
412 × 915 (915) in both panes with a 19-character name, and 320 px hides the
brand while the name still fits 113 × 51. A sweep of 10 widths × 3 panes × 4
drawer scroll positions found no clipped app copy: what remains is user data
under a deliberate two-line clamp (pad names, project and sample names).

## The bar's one word (2026-12-13)

Asked: 「オーディ…などのUI上の文言が途切れているところを減らして」, then
「変わってなくない？」 over a screenshot of the オーディオを開始 pill.

The audio button's label was still clipped because the pill's width came from
the *measured* text. A sweep of 700–1 600 px in this browser never reproduces
it — there the box is exactly its content — so the failing case is one where the
platform's Japanese font answers after the layout that sized the button: the box
keeps half-width metrics (54 px for eight kana) while the text paints at
1 em a character (112 px), and `m3e-button` ellipsises whatever does not fit
(`.label` is `nowrap` + `overflow: hidden` + `text-overflow: ellipsis`). Any
measurement that disagrees with the paint ends in `オーディ…`.

- The label is a span the app owns (`.app-bar-action-label`) whose inline size
  is reserved at 7 em — 98 px at the label size — under `html[lang="ja"]`. Six
  kana; the box no longer comes from whichever font measured it. English keeps
  its own content width.
- The action is `flex: 0 0 auto` with `max-width: none`, so a short bar
  ellipsises the project name instead of the verb. The name is user data; the
  verb is the app's first step.
- Copy: 「オーディオを開始」 → 「オーディオ開始」 and 「オーディオを再起動」 →
  「オーディオ再起動」, so the six-kana reserve covers the whole label.

The same sweep found two more clipped labels at 320 px, both in the drawer:
「コピーした音を貼り付ける」 lost 6 px of text and 「ブラウザに保持を依頼する」
lost 14 px, in a label box of 130 px. The drawer's panel content is 198 px wide
at 320 px, so a Japanese label there has to stay under nine characters.

- 「この音をコピー」 / 「コピーした音を貼り付ける」 → 「音をコピー」 /
  「音を貼り付け」; 「コピー元: パッド A1」 still names the source.
- 「ブラウザに保持を依頼する」 → 「保持を依頼」, after two lines that say what
  the browser may do without it.
- The empty screen's audio line wraps instead of squeezing its button: the same
  「オーディオを開始」 was clipped to 69 px of a 90 px label there.

Measured on the production build in real Chrome with the Service Worker
blocked: the bar's label box is 98 px and stays 98 px with `MS Gothic` forced
after load (before this change the box followed the glyphs), the pill is 166 px
and the transport 504 px at 721, 1 232 and 1 600 px; the drawer's 「音を貼り付け」
is 84 px of 84 and 「保持を依頼」 70 of 70 at 320 px. A sweep of 16 widths
(320–1 600 px) × 3 surfaces × 2 locales found 0 clipped labels and 0 px of
document overflow.

## Open work (structural, belongs to /redesign)

The stage layout closed the ordering, depth, and dead-space findings. What
remains is a data-model or product question rather than placement:

- **Bank switch during playback** now accounts for itself — the status line adds `ほかN件` and the step-number row marks the steps it cannot draw — but the model itself is still one shared pattern: a hit recorded on bank B plays while bank D is selected, and the only way to see it is to switch banks. One pattern per bank would match what the grid suggests and is a data-model change.
- **A 1 280 × 720 window scrolls the step matrix by 10 px.** Sixteen rows at the 24 px target floor need 414 px and the scroller has 463 px, but the seventeen row boxes include the number row and the last one still overhangs by 10 px. Recorded, not worked around; from 1 366 × 768 up nothing scrolls.
- **The entry chunk is still 1 000 KB** (241 KB gzip). Round 25 took the drawer's four panels, the import pipeline and the PocketBase SDK off the critical path (246 201 → 240 568 B gzip, plus 11 KB of lazy chunks), but the Material element layer remains ~57 % of the bytes and every element it registers — `m3e-list`, `m3e-slider`, `m3e-card`, `m3e-switch`, `m3e-dialog` — is imported by `src/m3e/elements.ts` at startup even though only the drawer uses it. Splitting per element is the next measurable step; it needs an audit of every `<m3e-*>` use so no surface renders an undefined element.
- **The editing verbs are single-cell except paint and undo.** A run can be painted or cleared by dragging and taken back with `Ctrl+Z`, but a step still cannot be *moved* (delete + re-enter resets a 50 % hit to 100 %), the strength cannot be typed as a number, and a bar cannot be repeated into another bank (33 gestures).
- **A pad's sound is copied; its MIDI note is not.** Deliberate — the note maps a controller — but the copy has no visible affordance on the stage beyond the snackbar, and the drawer is the only place that shows 「コピー元: パッド A1」.
- **Nothing records that a backup was ever taken.** Export is fast (3.55 MB in 0.27–0.31 s) and correct, but there is no last-export date, no per-project mark, and two projects are two downloads from a button 2 184 px inside the drawer scroller (0 px² visible at scrollTop 0). The storage block now reports `estimate()` usage and the browser's persistence answer, so a refused `persist()` is at least visible; a backup history is still missing.
- **The delete dialog is honest about scope but silent about copies.** It names the project and says it cannot be undone; it does not say the project has no other copy, and it offers no export.
- **The sum is unbounded.** Four pads at default gain already hand the destination a float of 3.56, sixteen at 1.5 reach 10.8 (+20.7 dB over full scale); there is no limiter, no meter, and nothing on screen says so. The new pad bars describe each pad's *setting*, not its output, and the per-step strength bar is velocity, not level. A master meter or a soft clip is an audio-graph change.
- **Sample editor** now lives in the drawer; it still has no waveform and no trim markers. The microphone strip draws a *take*, live and once filed; the assigned sample in the editor — imported or recorded — is still drawn nowhere, so trimming remains numeric.
- **No usage meter or large-sample progress**, no library search for 60+ projects, and two projects with the same name share one delete-dialog wording.
- **The other six parameters still cross a sample change.** The trim is re-fitted and announced now, but gain, pan, pitch, choke and one-shot still travel to the next sample unchanged; the reset is the manual way back, and the panel counts what has moved.
- **A pad in another bank still flashes where it cannot be seen.** A note that plays a pad outside the visible bank produces sound and a status count but no visible mark on the bank control, so it is easy to attribute the sound to the pad in front of you. The note handler now lives with the project, so the fix is a bank-level cue, not a plumbing problem.
- **A step still cannot be longer than one step.** `lengthSteps` is written as 1 by both the toggle and the recorder and no control sets it, while the scheduler drops the gate entirely for the 64 default one-shot pads. Velocity is shown and can be set in four levels, and it is announced as velocity rather than as the bar's fill. A tie handle and a sustained-pad default are a feature, not a placement decision.
- **Creating a duplicate project name is silent.** `snackbar.projectExists` is defined and referenced nowhere.
- **The microphone still has no input gain and no mono/stereo choice.** A take is whatever the browser delivered at the level the system set. The level is now visible while it arrives and the panel says when nothing is, but the level cannot be changed: gain before the WAV and a mono/stereo choice are audio-graph decisions, not placement, and the 30 s cap and the 50 ms floor remain the only bounds.
- **Only the microphone states its failures inside the drawer.** `.error-region` hit-tests under `.settings-drawer-container`, so every banner raised while the drawer is open is invisible: the sample import, sample delete, sync, and MIDI-learn paths still rely on it. The choices are a banner above the modal layer (which would then cover the drawer's first card) or an error line owned by each control — a per-panel decision, not a z-index.
