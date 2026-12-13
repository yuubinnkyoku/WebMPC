# Verification

This page maps WebMPC acceptance criteria to practical evidence.

## Automated Checks

Run these before shipping:

```bash
bun run typecheck
bun run lint
bun run build
bun run test
docker compose config
```

Current automated test coverage includes:

- MIDI message classification and monitor labels
- Web MIDI support detection, non-sysex access requests, input refresh, note-on/note-off/control-change event conversion, and old-access detachment on reconnect
- MIDI monitor history ordering and capped history size
- active input tracker release, remap, and drain semantics used by held keyboard and MIDI pads
- pad bank order, visible pad sorting, keyboard shortcut mapping, form-field shortcut suppression, and accessibility labels for bank, sample, MIDI, and shortcut states
- project creation with four banks and MPD218 default notes/mapping
- project name normalization for local edits and imported bundles
- project metadata updates based on the stored version, stale-caller version progression, immutable/sync-owned field preservation, and no-op project save detection
- valid PCM WAV metadata and blob persistence in fake IndexedDB, including RIFF/WAVE markers after reopening
- 16-bit PCM WAV encoding (header fields, stereo interleaving, clipping, and decoded length), microphone device planning (saved device present, gone, or unlisted before permission), recording-name numbering, DOMException-to-message mapping, and `micDeviceId` normalization
- missing-parent project, pad, sample, and sync-metadata update rejection; immutable pad position enforcement; cross-project sample assignment rejection; replacement-bundle pad/sample/MIDI mapping validation; cross-project/cross-mapping ID ownership protection; sample Blob size and SHA-256 content matching; and transactional rollback of failed project-bundle replacement writes
- project, pad assignment, and sample blob persistence after reopening IndexedDB
- project deletion and sample deletion cleanup paths
- pad/project metadata normalization, no-op pad save detection, and replaced project bundles
- default MPD218 mapping re-application, including no-op detection when the mapping is already current and a single mapping row when initialization runs concurrently
- project-wide MIDI note uniqueness across manual edits, MIDI Learn saves, preset application, imported bundles, and remote restores
- MIDI mapping normalization, unique names, no-op saves, valid note/target ranges, one-note-per-target enforcement, and missing-project application rejection
- decoded sample duration metadata updates and invalid duration fallback
- playback trim windows, pitch-to-playback-rate conversion, pitch-adjusted fallback playback duration, and AudioBufferSource playback when AudioWorklet is unavailable
- active audio project switching, previous-project unload, explicit deactivation, and stale asynchronous project-load/direct-import cleanup
- AudioWorklet sample rendering, pan/gain, pitch-independent stop release timing, choke groups, and sample/project unload release paths
- interface dictionary parity, placeholder parity, pluralisation, locale resolution, and Japanese formatting of dates and durations
- sequence step planning across lookahead windows and pattern wrap, stale-backlog skipping, per-tick caps, nearest-step quantization, event upsert/group helpers, and gate length normalization
- scheduled step playback through the audio engine, gated non-one-shot events, pads without samples being skipped, live-hit recording quantization, and transport start rejection before audio is ready
- AudioWorklet scheduled start frames, scheduled gate release, and delayed choke/stop frames
- Dexie sequence pattern/event persistence, per-pad-and-step upsert, out-of-range step rejection, project deletion cleanup, and export/import ID remapping for patterns, events, and pads
- malformed sequence bundle rejection for invalid patterns, missing patterns or pads, out-of-range steps, duplicate positions, and oversized gates
- sync metadata persistence and invalid timestamp normalization
- stale sync metadata cleanup when a project bundle is replaced
- project export/import round trips with valid PCM WAV data, RIFF/WAVE marker and SHA-256 preservation, local sync ID stripping, and rejection of missing sample file data
- project export filename formatting, including Unicode project names
- malformed project bundle rejection, including missing export metadata, invalid SHA-256 metadata, missing/empty/invalid sample data, broken pad references, and cross-project bundle data
- Data URL conversion and strict non-empty audio base64 Data URL validation
- audio file type and non-empty file validation before local sample import
- formatter utilities
- timestamp and time-of-day formatter fallbacks for invalid values
- sample load failure message formatting and long failed-sample list truncation
- persisted settings normalization, including master gain clamping and invalid payload fallback
- PocketBase filter value quoting
- PocketBase record timestamp parsing, including malformed timestamp fallback
- remote project summary normalization, including missing names, unknown or malformed project timestamps, and sample counts
- sync conflict timestamp decisions
- PocketBase unconfigured behavior for sync, sign-in, remote list, restore paths, remote payload stripping, post-sync remote ID assignment without local edit timestamp/version churn, and restored remote bundle ID remapping
- configured PocketBase sign-in/sign-out state, preservation of local project edits made while remote creation is in flight, deleted-remote recreation without treating transient lookup failures as missing records, and failed sample-upload retry behavior without duplicate remote project creation or false last-synced timestamps
- remote sample prune decisions, duplicate remote sample-file selection, and missing local blob detection
- project selection fallback behavior
- latest-project refresh ordering so delayed saves or sync completion cannot replace a newer selection with stale project data

The Docker frontend build is pinned to Bun 1.3.14, requires the committed `bun.lock`, and excludes local dependencies, build output, Git history, environment files, coverage, and logs from the build context.

On 2026-07-15, Docker Desktop 4.82.0 built the frontend image from the frozen lockfile and started both Compose services. The frontend root, SPA fallback, manifest, service worker, and AudioWorklet returned HTTP 200. The same-origin `/pb/api/health` proxy returned PocketBase HTTP 200, the built JavaScript contained the `/pb` base URL, the manifest used `application/manifest+json`, the service worker used `Cache-Control: no-cache`, and PocketBase port 8090 was bound to host loopback only. A browser-created project showed 16 pads and `PocketBase configured` without console errors. A temporary marker in the named `webmpc_pocketbase_data` volume survived a PocketBase restart and Compose shutdown, then was removed successfully.

Also on 2026-07-15, an isolated PocketBase 0.23.12 environment verified email/password sign-in, empty-project sync, `Load remote`, and restore-as-new through the Docker frontend. PocketBase contained one remote project with 64 pads, zero samples, and no leaked local `remoteId`; the browser retained the original project and created a separate `Live sync smoke restored` project. This check also confirmed that `webmpc_projects.samples` must allow an empty array and both sync collections must provide the `updated` Autodate field used by remote sorting.

On 2026-07-16, an isolated PocketBase 0.23.12 environment contained 501 authenticated `webmpc_projects` records. The WebMPC Sync panel reported `Loaded 501 remote projects`, rendered 501 restore controls, and included both `Pagination 001` and `Pagination 501` with no visible or console errors. This verifies that the live remote-project list crosses the PocketBase SDK's 500-record request page instead of stopping at the first page. The temporary account, records, container, and volume were removed afterward.

Also on 2026-07-16, a separate isolated PocketBase project contained one valid 64-pad project with 501 sample metadata entries and 501 matching PCM WAV file records. PocketBase reported two `webmpc_samples` pages (500 + 1). WebMPC restored the project with 502 Assigned sample options including `Empty`, `sample-001.wav`, and `sample-501.wav`; after a full page reload the same 502 options remained in local IndexedDB with no visible or console errors. The restored local project and all temporary remote resources were deleted afterward. This verifies pagination of remote sample-file lookup as well as multi-page restore persistence.

Also on 2026-07-16, an isolated PocketBase environment verified live conflict and deleted-remote recovery behavior. Initial sync created one remote project with 64 pads and zero samples. After its embedded project timestamp was moved into the future, `Sync now` displayed the remote-newer conflict message and left both the remote record ID and future timestamp unchanged. After that remote record was deleted, another sync replaced the stale local remote ID with a newly created record containing the same project data. The browser reported no console errors, and the temporary local project, account, container, and volume were removed afterward.

## Browser Smoke Check

With the dev server running, open the Vite URL printed by `bun run dev` such as `http://127.0.0.1:5173`. If that port is already occupied, Vite may use the next available port.

- project list appears
- selected project editor appears
- `Start Audio` appears
- 16 pads appear
- `Import audio`, `MIDI Learn`, `Enable MIDI`, `Sync now`, `Load remote`, `Settings`, and `Export project` appear
- the Sequence panel appears with `Play`, `Record`, `Clear`, 16 step columns, and one row per visible pad
- no visible error banner appears
- browser console has no errors
- at a 390 x 844 viewport, the main UI still shows the controls above, 16 pads, no visible error banner, no `Invalid Date`, no browser console errors, and no document-level horizontal overflow
- the page follows the system light and dark scheme, with text and containers using only `--md-sys-*` tokens
- the bank segmented control, sample select, one-shot switch, master-gain slider, confirmation dialog, and step cells all change state when used
- the step grid keeps one tab stop; arrow keys, `Home`, and `End` move focus between cells
- the delete dialog opens from the project row, `Escape` closes it, and cancelling leaves both the project and the app shell intact
- `Settings` → `言語` switches the interface between Japanese and English, updates `<html lang>`, re-translates visible status text, and survives a reload
- Japanese copy renders without clipped labels or document-level horizontal overflow at 390 x 844, and the English dictionary leaves no Japanese strings in the workspace
- every card title renders at the same type size (title-medium), and the project count sits in the Projects card header
- deleting a project, deleting a sample, and clearing the sequence each show a snackbar that dismisses itself, Escape dismisses it, and focus moves to a stable control in the same card
- `すべて停止` stops the sequencer transport, clears the Record arm, and returns the transport button to `再生`
- `停止` silences the hit that was already queued: with hits on steps 1/5/9/13 at 120 BPM, the audio output after the click is silence, not one more hit 60-120 ms later
- a tempo change during playback keeps the step that is sounding and starts the new spacing at the next one, with no step arriving out of order
- the first step lights with the first sound, not before it, and a painted run of steps comes back with one `Ctrl+Z`
- dragging across empty cells fills the run and dragging across filled ones clears it; on a touch screen the same drag scrolls the grid instead
- `Shift` on a step raises its strength and stops at 100 %; `Alt` lowers it and stops at 25 %; a full hit is never replaced by the softest one
- taking a hit away offers `元に戻す` in the snackbar, and the action restores the step at the strength it had
- `MIDI を有効化` is offered in the app bar while access has not been granted this session, and pressing it connects the controller without opening the settings drawer
- a MIDI note on a pad with no sample produces no recorded step, and says so once per pad instead of on every press
- learning a note another pad already owned names that pad in the snackbar
- while Record is armed the sticky bar carries a rule and the stage a ring, and the status line reads `録音中` rather than `再生中`
- at 390 x 844 the pattern pane holds document height = viewport, with the step grid scrolling inside its card
- an error raised from a card below the fold scrolls its banner into view, with the title and the localized message on separate lines
- with the bundle's request blocked or reset, the boot shell states 「アプリを読み込めませんでした…」 in `role="alert"` with a focused 再読み込み button instead of spinning forever
- the boot shell is a `role="status"` region with visible text from first paint, and a slow-but-successful download never reaches the failure state (measured at 120 kbps / 2× CPU)
- the pad editor's disclosure counts how many of a pad's seven parameters are away from their default, `音作りを初期状態に戻す` puts all seven back in one press, and the snackbar's `元に戻す` restores them — including while the drawer that owns the button is open
- each pad with a sample draws a level bar whose fill is `gain / 1.5`, and a muted pad draws an empty track in the error role
- `Escape` in a changed parameter field reverts the draft and keeps the drawer open; a second `Escape` on a clean field closes it
- offline, after one online visit, `/icons/apple-touch-icon-180.png`, `/boot-watchdog.js`, and `/sample-worklet.js` all answer from the precache
- `index.html` in the production build carries the stylesheet inline and no `link[rel=stylesheet]`, and the app is styled under the production `Content-Security-Policy`
- a BPM outside 20-300 shows `20〜300 の範囲で入力してください` with `aria-invalid` instead of silently reverting

Latest local smoke evidence: on 2026-06-17, `bun run dev` served `http://localhost:5173/`; desktop and 390 x 844 viewport checks both showed 16 pads, no `Invalid Date`, no visible error text, no console errors, and no document-level horizontal overflow on mobile.

On 2026-06-18, a browser flow created a new project, initialized audio, changed pad A1 pitch to `+12`, reloaded the page, and confirmed that the project and pitch value persisted with no console errors. File-picker upload and download capture are not supported by the automated browser surface, so sample blob persistence and export/import remain covered by the IndexedDB integration tests above and the manual checks below.

Also on 2026-06-18, the production build was served with `bun run preview` on `http://localhost:4173/`. The app, manifest, service worker, and `sample-worklet.js` returned HTTP 200. After one controlled reload, the preview server was stopped; the app shell still rendered without console errors and a separate request for `sample-worklet.js` returned the cached AudioWorklet source, confirming both are available from the generated service worker precache.

On 2026-07-15, the production preview restored a local project, displayed all 16 pads and major panels, switched from bank A to bank B, and showed B1-B16 without a visible error or console error. At 390 x 844 it retained 16 pads with no invalid date, overflowing buttons, or document-level horizontal overflow.

Also on 2026-07-15, a production-preview lifecycle check started audio, created a second project, switched to it immediately, waited for the original project's asynchronous audio load to settle, and confirmed the second project remained selected with 16 pads and no console error. Switching back also retained 16 pads without a visible error; the temporary project was then deleted.

On 2026-07-16, a development-server check started audio, created two temporary projects, and selected A then B without waiting between clicks. The latest B selection remained active with 16 bank-A pads, no visible error, and no console error. Both temporary projects were removed afterward while the pre-existing local project remained intact.

Also on 2026-07-16, the current development build restored the existing local project, rendered 16 pads and all major panels, and switched to bank B with B1-B16 intact. Desktop and 390 x 844 checks had no visible error, no `Invalid Date`, no console error, no document-level horizontal overflow, and no overflowing visible buttons. The automated browser accepted the audio-start gesture but kept its AudioContext in the browser-resume state, so audible playback remains a manual hardware/browser check.

On 2026-12-08, a headless Chrome 158 session drove the development server through the Chrome DevTools Protocol. It created a project, confirmed 16 pads plus a Sequence panel with 16 step columns and 256 step cells, toggled a step, reloaded, and confirmed the step persisted. It then started audio (`Audio ready with AudioWorklet`), clicked `Play`, observed the transport switch to `Stop` with the playhead advancing, armed `Record`, clicked pad A3, and confirmed a second step appeared. Reloading showed both steps, and `Stop` returned the transport to `Play`. The 390 x 844 emulation kept the document width at 390 px with 16 pads and 256 cells, no `Invalid Date`, and no visible error. JavaScript console errors and unhandled exceptions were empty; the only failed request was Chrome's automatic `/favicon.ico` fetch, which the dev server does not serve (the app uses `/favicon.svg`). Audible output, physical MIDI recording, and real hardware timing remain manual checks because headless Chrome has no audio device.

On 2026-12-08, the Material 3 rebuild was smoke-checked against the production preview on `http://localhost:5200/` and the development server. A project was created and the page showed 16 pads, 256 step cells, the bank segmented control, and the Sample/MIDI/Sync/Settings cards. A step was toggled and persisted across reload; the one-shot switch toggled and persisted; the delete dialog opened, `Escape` and `Cancel` closed it, and confirming removed the project without unmounting the shell. Audio started with `Audio ready with AudioWorklet`; `Play` switched to `Stop`, `Record` armed with `aria-pressed=true`, and pressing pad key `3` produced a second recorded hit. At 390 x 844 the document width stayed 390 px in light and dark, with the app-bar subtitle hidden and the step matrix scrolling inside its card. Arrow keys, `Home`, and `End` moved focus across the step grid while keeping one tabbable cell. Light and dark screenshots showed the token palette, and production console output had no errors or page exceptions.

Also on 2026-12-08, the end-user review findings were re-checked in headless Chrome against the production preview on `http://localhost:5200/`. The bank segmented control started with A checked (`aria-checked="true"`, filled) and switched to B with B1-B16 pads and the Sequence rows following; pressing `Q` while a pad button had focus triggered pad A5 and left no error callout; before `Start audio`, `Play` and `Record` were disabled and the hint read "Click Start audio before playing or recording the sequence", and pad shortcuts before audio changed the selection without raising the banner; `Enable MIDI` showed a disabled "Requesting MIDI..." label during a mocked 900 ms permission request and settled on "Refresh MIDI" with no banner. Typing `2` in the name field still appended to the name instead of triggering a pad. At 390 x 844 in light and dark the document and body scroll widths matched the 390 px viewport, and there were no console errors or page exceptions. The Material checker reported 0 findings, the browser smoke run reported 0 blocking findings with one tap-target warning for controls drawn under 40 px, and the confirmation dialogs still focused `Cancel` on open and returned focus to their trigger on close.

On 2026-12-08, the Japanese/English interface was checked in headless Chrome against the production preview on `http://localhost:5200/` with a `ja-JP` browser locale. The page started with `<html lang="ja">`, `プロジェクトが選択されていません`, and the Japanese app-bar subtitle. Creating `テスト キット` produced 16 pads with `パッド A1、なし、MIDI 36、ショートカット 1`, headings `オーディオ / パッド / シーケンス / サンプル / MIDI / 同期 / 設定`, the summary `120 BPM · 16 ステップ · バンク A · 0 ヒット`, and `Play`/`Record` disabled before audio. The delete dialog showed `プロジェクトを削除しますか？`, focused `キャンセル`, and left the project intact. Selecting `English` changed `<html lang>` to `en`, replaced every Japanese workspace string with the English dictionary, and persisted through reload; switching back restored Japanese. Light and dark 390 x 844 runs had no document overflow, and the run recorded no console errors or page exceptions. Audible playback and hardware MIDI remain manual checks.

On 2026-12-09, the `/normalize` pass was checked in headless Chrome against the production preview on `http://localhost:5200/` at 1280 x 900 and 390 x 844, light and dark. Every card title measured 16 px on a 25.6 px line (`title-medium`), including `オーディオ`, which had rendered at 14 px. The project count moved to the Projects card header (`プロジェクト` left, `1 件` right) and the app-bar pill was gone. Step cells measured 48 x 48, the sequence matrix still scrolled inside its card, and the document had 0 px horizontal overflow at both widths. Deleting the only project produced `m3e-snackbar` with `role="status"` and the text `「新しいキット」を削除しました`, which auto-dismissed after 6 s; the rail then showed `0 件` with the empty line. Toggling one step and confirming `クリア` produced `シーケンスを消去しました` and left 0 filled cells. The sample card header showed `パッド A1 · MIDI ノート 36` under the title with the MIDI actions beside it. Light and dark runs recorded no console errors or page exceptions, and the Material checker reported 0 findings.

Also on 2026-12-09, the fixes from the controller and tester reports were re-checked in headless Chrome against the production preview. `すべて停止` now stops the transport: after `再生` and `録音`, the click returned the transport button to `再生`, set `録音` to `aria-pressed="false"`, and removed the `録音待機` line. `MIDI を有効化` from scroll position 678 moved the page to the top and placed the alert at 65 px in the viewport, reading `エラーが発生しました` on one line and `MIDI の使用が許可されませんでした。…` on the next; the snackbar element kept `role="status"` but reported `aria-live="off"`, a persistent visually hidden `role="status"` region held the same text, and Escape closed the snackbar. Confirming a project delete moved focus to the new-project name input. `MPD218 を適用`, `プロジェクトを書き出す`, and an import each produced their snackbar message, and the former `準備完了` line was gone. A BPM of `0` stayed in the field with `aria-invalid="true"` and the range message, then `128` saved and updated the summary. At 390 px the delete dialog title broke as `プロジェクトを / 削除しますか？` with no orphan particle, the document had 0 px horizontal overflow, and no console errors or page exceptions were recorded.

## Manual Hardware Checks

These require Windows Chrome, speakers or headphones, and an MPD218 or another USB MIDI controller.

1. Open the app over HTTPS.
2. Click `Start Audio`.
3. Import a WAV, MP3, or OGG sample.
4. Assign the sample to pad A1.
5. Click pad A1 and confirm audible playback.
6. Press `1` and confirm pad A1 triggers; use `Q`, `A`, or `Z` to confirm the shortcut grid follows the visible bank.
7. Tab to the pad surface once, then use the arrow keys, Home/End, and ctrl+Home/End; confirm focus and the selected pad move together and that Space or Enter plays the focused pad.
8. Open a delete confirmation and press `Q`, `A`, or `Z`; confirm no pad flashes and no sample plays while the dialog is open.
7. Adjust gain, pan, pitch, trim, choke group, and master gain.
8. Confirm playback changes accordingly, and that the pad's level bar matches what you hear: turn a pad's gain to 0 and back and check the bar empties and returns.
9. Tune several parameters, then press `音作りを初期状態に戻す`; confirm the sound returns to the untouched sample and `元に戻す` brings the tuning back.
9. Trigger a long sample or gated pad, click `Stop all`, and confirm playback stops.
10. Turn off `One-shot`, hold the on-screen pad or its keyboard shortcut, then release and confirm playback stops.
11. While holding a gated keyboard pad, switch banks or move focus away from the browser and confirm the original pad stops instead of remaining audible.
12. Click `Enable MIDI` and grant browser permission.
13. Hit the physical pad mapped to MIDI note 36.
14. Confirm the MIDI monitor shows the note and the assigned sample plays.
15. Turn off `One-shot` for the assigned pad, hold the physical pad, then release it and confirm MIDI note-off stops playback.
16. Change a pad MIDI note, click `Apply MPD218`, and confirm bank A notes return to 36-51.
17. Use `MIDI Learn` on another pad, hit a physical pad, and confirm the mapping changes.
18. Use `Clear MIDI` and confirm the physical pad no longer triggers that WebMPC pad.
19. Assign samples to a few pads, program steps in the Sequence panel, click `Play`, and confirm the pattern loops in time at the project BPM.
20. While the transport plays, arm `Record`, hit on-screen pads, keyboard shortcuts, and an MPD218 pad, and confirm each hit lands on the nearest step and plays back.
21. Turn off `One-shot` on a sequenced pad, add a step, and confirm the gate releases instead of sustaining after `Stop`.
22. Change the project BPM while the transport is playing and confirm playback restarts at the new tempo without stuck voices.
23. Reload the page, click `Start Audio`, and confirm the programmed and recorded steps still play back.

## Persistence Checks

1. Create a project.
2. Import a sample and assign it to a pad.
3. Reload the page.
4. Confirm the project, pad assignment, MIDI note, and sample metadata remain.
5. Click `Start Audio`.
6. Confirm the sample can be played again from the on-screen pad.
7. Change master gain, reload the page, and confirm the setting remains.
8. Delete the local project and confirm it disappears from the project list after confirmation.
9. With audio already started, switch between two projects that have assigned samples and confirm the new project's pads play without restarting audio while the previous project's gated voices stop.
10. Program and record sequence steps, reload the page, and confirm the steps remain.
11. Delete the project and confirm its sequence pattern and events are removed with it.
12. Create the first project and confirm `navigator.storage.persisted()` reports `true` in a normal (non-incognito) profile, or that the app continues normally when the browser refuses.
13. Arm `録音` before pressing `再生` and confirm the transport button reads `録音待機`
    and the summary reads `再生すると録音します`; after `再生` it reads `録音中`.
14. Suspend the audio context while the transport plays (`await ctx.suspend()` in the
    console) and confirm the Audio card reports `オーディオが中断されました。…`, the
    transport buttons disable, and `オーディオを開始` restores both.
15. Fill the profile's storage quota and create a project; confirm the banner states
    that nothing was saved and that existing projects are intact, in the active language.
16. Select `English` while that banner is open and confirm the message translates instead
    of disappearing.
17. Type a tempo, wait a moment, and reload **without leaving the field**: confirm the
    project reopens at the tempo that was typing, and that the live tempo and the field
    never disagree while the digits are in range.
18. Point the saved `currentProjectId` at an id that does not exist (or delete the open
    project from another tab) and reload: confirm the stage stays empty, the snackbar says
    the project was not found, and no other project opens by itself — then reload again and
    confirm it still does not.
19. With projects in the library and none open, confirm the empty state names how many are
    stored and that `プロジェクトを開く` opens the list.

## Import / Export Checks

1. Export a project from Settings.
2. Import the downloaded `.webmpc.json`.
3. Confirm a separate imported project appears.
4. Confirm the original project remains.
5. Confirm assigned sample data exists in the imported project.
6. Confirm sequence steps exist on the imported project and point at the imported pads, not the original pad IDs.
7. Damage a profile so one pad points at a sample row that no longer exists, then export:
   confirm the export still completes, the snackbar says the affected pads were written empty,
   and that the bundle imports back cleanly.
8. Delete one sample's blob row and export: confirm the banner names the sample it could not
   include instead of saying only that the export failed.

## Pad Transfer Checks

1. In the sample panel, press `この音をコピー`, step to another pad with `次のパッド`, and press
   `コピーした音を貼り付ける`: confirm the sample, gain, pan, pitch, trim, choke group and
   one-shot all arrive, and that `元に戻す` restores the target exactly (including a target
   that had no sample).
2. On the stage, select a pad, press `Ctrl+C`, select another pad and press `Ctrl+V`: confirm
   the same transfer. Copying a pad with no sample and pasting it onto a pad with one must
   clear the sample, not leave it behind.
3. Confirm the copy carries no MIDI note: the target keeps its own note.

## File Intake Checks

1. On a fresh profile with no project, press `プロジェクトファイルを読み込む` on the empty stage:
   confirm the file picker opens *without* opening the settings drawer first, and that choosing
   an exported bundle opens it with 16 pads.
2. Drop a `.wav` onto a pad: confirm the overlay says `ドロップして読み込む`, the file is
   imported, the pad under the pointer plays it, and the snackbar names the file.
3. Drop the same file again: confirm the project still holds one sample row and the notice says
   the existing copy is used.
4. Drop a file onto a pad that already has a sample: confirm the notice says the pad's previous
   sample was replaced and `元に戻す` restores it (measured: `snare.wav` → undo → `kick.wav`).
5. Drop a `.txt`: confirm the error names the file and no sample row is created.
6. Drop a `.webmpc.json`: confirm a second project appears and the original is untouched.
7. Drop an audio file with no project open: confirm `先にプロジェクトを作成するか開いてから…`
   and that the browser did not navigate away from the app.
8. Select two files in the sample picker at once: confirm both are stored, the first is assigned
   to the selected pad, and the notice states the count.

## Microphone Recording Checks

Run against the production build with Chromium's fake capture device (`--use-fake-device-for-media-stream`) plus a wrapped `enumerateDevices` that adds two named inputs. Measured 2026-12-13:

1. Open `設定とデータ` → sample panel: confirm `入力マイク` lists `既定のマイク` and every audio input, and that the device names appear only after permission (before it, the list holds the default alone and the panel says that choosing asks). Touch the picker: confirm the browser asks for the microphone there, before `マイクから録音` is pressed, and that the list gains the real names afterwards (measured with permission granted after mount: one `getUserMedia` from the picker, then `既定のマイク`, `Fake Default Audio Input`, `Fake Audio Input 1`, `Fake Audio Input 2`, status `マイクを使えます。`). Repeat with the keyboard: focus the picker and press `ArrowDown` (measured: same one call).
2. Choose a named input, press `マイクから録音`, and read the console: `getUserMedia` must receive `deviceId: { exact: <chosen id> }` with `echoCancellation`, `noiseSuppression`, and `autoGainControl` all `false` (measured: one call, `mic-usb`).
3. Confirm the status line counts seconds, that `停止してパッドに置く` ends the take, and that the snackbar names the file. Measured: `録音中 1 / 30 秒` → `「マイク 1.wav」を読み込みました`; the row reads `マイク 1.wav · 1.38s · 237.8 KB · A1 で使用`; the stored blob starts with `RIFF` and is `audio/wav` (243 472 B).
4. Reload and reopen the panel: confirm the picker still shows the chosen input (measured: `mic-usb` after reload).
5. Make the chosen input fail with `OverconstrainedError`, then press record: confirm the default input is opened, the picker returns to `既定のマイク`, and the notice reads `保存していたマイクが見つからないため、既定のマイクを使います。`; the take is still stored in order (`マイク 2.wav`).
6. Press `オーディオを開始`, then play the recorded pad: confirm no error banner appears (the stored WAV decodes in the engine).
7. At 390 × 844 and 320 × 568 with the drawer open: confirm the document does not exceed the viewport, the block has no horizontal overflow, and the button label is not clipped (measured: 390 × 844 = 390 × 844, 320 × 568 = 320 × 779 as before this feature).
8. Refuse the microphone (or force `NotAllowedError`): confirm the sentence `マイクの使用が許可されていません…` appears *inside* the panel, under the button, is hit-tested on top of the drawer, and that no app banner is left behind it. Repeat with `NotFoundError`: `マイクが見つかりません…`. Pressing record again clears the sentence while the next attempt runs (measured: 268 × 69 px at 390 px, `errorIsOnTop` true, banner absent, retry recorded `マイク 1.wav`).
9. Start a take, step to the next pad with the panel's arrows, then stop: confirm the audio lands on the pad that was selected when recording started, and that the panel returns to that pad (measured: take on A1, panel back on A1 with `マイク 1.wav`, A2 still empty).
10. Run the dev server, not the preview, and press `マイクから録音`: confirm the status line leaves `マイクを準備しています…` within a second and counts up. This is the regression check for the StrictMode latch — the panel used to open the microphone, decide it had been unmounted, release the stream, and sit at `準備しています` with a disabled button, while the picker kept showing `既定のマイク` alone (measured after the fix: dev and production both reach `録音中 2 / 30 秒` and store `マイク 1.wav`; 24 checks each).
11. With permission still unanswered, grant the microphone from the address bar's icon while the drawer is open: confirm the picker gains the input names and the hint `入力マイクを選ぶと、ブラウザが使用の許可をたずねます。` disappears without touching the picker (measured with a stubbed `PermissionStatus` that emits `change`: `既定のマイク` alone → `既定のマイク`, `Fake Audio Input 1`, `Fake Audio Input 2`; hint removed).
12. Replace `navigator.mediaDevices.getUserMedia` with a promise that never settles, then press record: confirm the panel keeps `マイクを準備しています…`, adds `いつもより時間がかかっています…` only after 8 s, keeps the document within the viewport, and still closes from the drawer's close button with no console error. Releasing that captured stream must not print `録音を保存できませんでした。` — the released take is not a save failure (unit-tested: the release path fails without the observed-promise line).

13. Press `マイクから録音` and watch the strip under the button: it must appear within a second labelled `入力中の波形`, 56 px tall, with columns whose heights change between frames (measured: 294 × 56 px at 532 px, 294 columns, bars 1–52 px, ink 1 059 → 1 677 px between frames). A strip that stays flat while the room is noisy means the wrong input is selected, not that the drawing failed.
14. Stop the take: the live strip must be replaced by `マイク 1.wav の波形`, drawn from the saved audio, and the caption must name the file, the pad, and the length (measured: `マイク 1.wav をパッド A1 に置きました（3.48s）。`, ink 2 226 px; 268 px wide at 390 px with 0 px document overflow).
15. Record with a silent input (`--use-file-for-fake-audio-capture=<12 s of silence>`): no warning at 1 s, `音が入っていません。ミュートになっていないか、選んでいる入力が正しいか確認してください。` from 2 s, the saved strip draws only the centre line, and the take is still filed (measured: baseline alone with a 1 px tallest column, warning at 3.7 s, `…（4.14s）`). Muting the interface by hand repeats this check.
16. With the drawer open, read the app bar's round button: its `aria-label` and `title` must be `ステップ録音` at rest, and `ステップ録音の待機を解除` once armed; the pattern status line must say `ステップ録音中` while it records, and the microphone panel must end by saying that button writes pad hits into the pattern and does not use the microphone (measured: both attributes `ステップ録音`; armed at 390 px the button read `ステップ録音の待機を解除` and the status line `再生すると録音します · 1小節（16分音符） · バンク A · 0 ヒット`; 0 px document overflow at 390, 1 024, and 1 280 px).

Automated checks cannot prove what is actually captured: listen to a take from the real microphone you selected.

## Sample Inventory Checks

1. Import a file, then press `サンプルを解除`: confirm the sample stays in the project and the
   inventory summary reads `N 件 · size · 未使用 1 件`.
2. Open the inventory: confirm each row shows duration, size, and either `A1 で使用` or `未使用`,
   and that its delete button names the file.
3. Delete an unused sample: confirm the row and its blob are gone and the notice states the bytes
   freed. Delete a used one: confirm the dialog names the pads and the step count first.
4. Open `設定とデータ` → `データの保存場所`: confirm a real usage figure against the quota, the
   browser's persistence answer, and (when storage is not persistent) the request button.

## Tempo Checks

1. At 1280 px, type a tempo into the app bar field and reload without leaving the field: confirm
   the value survives.
2. At 390 px, switch to the pattern pane, type a tempo into the card field, and reload without
   leaving the field: confirm the value survives (both fields render the same control).

## PocketBase Checks

Follow `docs/pocketbase.md` for setup and collection rules, then verify:

- sign-in succeeds when PocketBase is configured
- app remains usable when PocketBase is not configured
- `Sync now` creates or updates remote project and sample records
- sequence patterns and events remain local and are not uploaded by `Sync now`
- synced remote project JSON does not include local-only project `remoteId` or sample `remoteFileId` metadata
- missing local sample file data is rejected before remote project writes; sample file upload failures surface as sync errors instead of a successful sync message, and do not update the local last-synced timestamp
- successful sync records last-synced state in sync metadata without marking unchanged local project content as edited
- `Load remote` lists remote projects, including projects beyond the first PocketBase page when enough records exist
- `Restore` imports a remote project as a separate local project and fails without partial local writes when remote sample files are missing or empty
- restored sample metadata receives fresh local IDs and does not keep stale remote file IDs from the remote project payload
- remote-newer conflict does not overwrite remote data and prompts restore

## Android Chrome Checks

1. Open the HTTPS app URL on Android Chrome.
2. Confirm the pad grid fits the viewport.
3. Tap pads and confirm touch feedback.
4. Confirm local project data survives reload.
5. If USB MIDI is available on the device, repeat the MIDI checks.
On 2026-12-09, the round-4 evaluator fixes were checked in headless Chrome against the development server. The pad surface exposed exactly one tab stop (the selected pad); `ArrowRight` moved A1 to A2, `ArrowDown` to A6, and `End`/`Home` stayed inside the row, with the tab stop following the selection. Opening the delete dialog and pressing `Q`, `A`, and `Z` produced no pad flash and no selection change; closing it restored the shortcuts. Creating a project announced `「検証」を作成しました` through the polite live region. An invalid import raised the error banner in the flow (`top: 72`, bottom `198`) with the first form field starting at `265`, so the banner no longer covered the field or the 作成 button; a repeated identical failure re-inserted the `role="alert"` node. At 390 px the step matrix kept its row label pinned at the scroller's left edge (`x 33`) at maximum scroll, the right-edge fade appeared only while steps were hidden (`data-overflow="true"`) and cleared at the end (`mask: none`), and the document width stayed 390 px. With `-webkit-text-size-adjust: 200%` at 320 px the document stayed 320 px wide, no pad or button overflowed its box, and the pad name clamped inside the pad. The bank segments measured 48 px wide after the change, and the language and sample selects drew a 3 px secondary focus ring (`rgb(98, 91, 113)`) on the field host. The manifest listed 192 px, 512 px, and maskable 512 px PNG icons plus a 180 px apple-touch-icon, and the service worker precached 11 entries. `navigator.storage.persist()` was called once after the first project write and was denied in the fresh headless profile, as Chrome does without install or engagement. The Material checker reported 0 findings for `src`; the browser smoke run reported 0 blocking findings and one tap-target warning for the 27 px select row inside its field. At 1280 x 900, 1366 x 768, 390 x 844, and 320 x 844 in light and dark the page showed 16 pads, 256 step cells, 9 cards, 0 px document overflow, no visible error, and no console errors.

On 2026-12-10, the round-10 network and lifecycle fixes were measured in headless Chromium. Because `bun run preview` serves without compression, the build was also served by a gzip server that mirrors the nginx configuration: at 400 kbps / 400 ms RTT the first contentful paint fell from 1 328 ms to 1 116 ms and the app mounted at 5.7 s, while at 1 600 kbps it fell from 1 008 ms to 908 ms (median of three runs each). With the bundle request reset, the boot shell replaced its progress bar with 「アプリを読み込めませんでした。通信状況を確認して、再読み込みしてください。」 in `role="alert"` at 1.2 s, its 再読み込み button was focused, and pressing it mounted the app; with the request held open the same state appeared at 12.2 s, and a slow-but-successful load never showed it. Offline after one online visit, the 180 px apple-touch icon, `boot-watchdog.js`, and `sample-worklet.js` all answered 200 and 16 pads rendered. Injecting the production `Content-Security-Policy` header produced 16 pads, the token surface colour, and zero console messages or violations with the inlined stylesheet; twelve viewport/scheme combinations (320, 390, 768, 1280, 1920, 2560 by light and dark) each showed 16 pads, 256 step cells, no document overflow, no error banner, and an empty console.

On 2026-12-10, the round-11 first-run and Japanese-copy fixes were measured in headless Chromium against the production preview. A fresh profile with no IndexedDB now shows `プロジェクトを作成` and `プロジェクトファイルを読み込む` in the centre card at 1280 x 900 and 390 x 844; the first creates one project through the rail's own write, and the second opens the real file chooser. After creating a project, the pad card carries `サンプルを読み込む` at y=388 (the sample card itself was at y=2 460); pressing it opens the file chooser, and importing a 0.25 s WAV auto-assigned pad 1 and removed the callout. Pressing a pad with no sample while audio is ready now announces `このパッドにはサンプルがありません。「サンプル」から読み込んで割り当ててください。` in the live region and the snackbar within 400 ms. At 390 px, a project named `冬のセッション（深夜のドラムンベース・デモ）` wraps as `冬のセッション（深夜の` / `ドラムンベース・デモ）` with no orphaned `ー`, and its delete button reads `…デモ）を削除`; a Latin name still reads `Kick を削除`. The sequencer instruction moved above the grid (y=1 400, grid at y=1 458). Twelve viewport/scheme combinations each rendered 16 pads and 256 step cells with 0 px document overflow, no error banner, no console error and no boot shell, and an offline reload still rendered 16 pads. `bun run test` reported 199 passing tests.

On 2026-12-10, the round-12 keyboard, English-locale and composition fixes were measured in headless Chromium against the production preview. Focusing BPM at 390 x 844 and shrinking the visible viewport to 340 px moved the field from 361.6–388.8 (off-screen, scrollY 0) to 156.8–184.0 (scrollY 364) inside the visible area; with the creation toast open, focusing the field removed the toast and all three hit-test points resolved to the input instead of `m3e-snackbar`. The delete dialog at 320 x 280 showed its full 46 px message (30 px before), and the project rail at 320 x 300 kept its 200 px cap with the 作成 button at 231–271. Importing a corrupt WAV on a fresh profile produced only `Could not decode corrupt.wav as audio. The file may be corrupt.`, removed the sample, and left pad A1 `Empty` (reproduced twice). An en-GB browser showed `10/12/2026` while en-US kept `12/10/2026`; the English rail label `Project name` measured 74 px in a 129 px field and the 320 px date fit 71/71. At 1280 the pad title, grid, sequence, sample and settings headers all start at x=369, the bank control ends at 1 247 like the transport, the project header is outlined, and only one filled button remains above the fold before a project exists. Twelve viewport/scheme combinations again rendered 16 pads and 256 step cells with 0 px overflow, no error banner and no console error; `bun run test` reported 205 passing tests and `check_material.py src` reported 0 findings.

On 2026-12-10, the round-13 export, landscape and announcement fixes were measured in headless Chromium against the production preview. Importing a corrupt WAV before Start audio produced the decode banner, left pad A1 `なし` and added no sample; a valid WAV imported at the same point still assigned pad 1. Deleting a project while its creation toast was visible announced 「新しいプロジェクト」を削除しました, and the keyboard case still resolved all three hit points to the focused input. Play and Stop announced only 再生中 and 停止中, the sequence summary no longer carried `aria-live`, and the snackbar host reported `role="presentation"`. The same bundle imported twice produced `Round Trip Kit（読み込み）` and `Round Trip Kit（読み込み） 2`. Exporting a 20 021 444 B WAV showed `書き出し中…` with two painted frames around a 1 391 ms long task and produced a 26 717 518 B `big-export.webmpc.json` in 1.82 s, with the file name in the confirmation. Focus after create landed on the new project row, the audio subtitle exposed a status role, and the MIDI enable button pointed at `midi-reason`. Twelve viewport/scheme combinations again rendered 16 pads and 256 step cells with 0 px overflow, no error banner and no console error; `bun run test` reported 207 passing tests and `check_material.py src` 0 findings.

On 2026-12-10, the round-14 library-scale, print and 200 % text fixes were measured in headless Chromium against the production preview. In a 22-project rail the name box stopped at two lines and all 22 visible labels were distinct, including three rows starting `Harbor Lights`; six 119-character names remained clamped with the full text in `title`. With the rail scrolled to its end (`scrollTop` 2073) the creation form stayed at y=81 and accepted input in light and dark; at 390 x 844 it stayed `static`, scrolled away with the page, and the document measured 390 px. At 200 % text the import-error banner measured 390 px document width with a 286 px callout and a fully visible dismiss button, the clear dialog's title wrapped to 207 px inside a 327 px surface, the Japanese sync row no longer widened the 320 px document, and the pad keyboard badge ended at x=65 inside a pad ending at x=92. Printing the six-sample fixture at A4 produced 2 pages with all 16 steps visible and 6 elements crossing a page boundary (4 pages and 11 steps before), black text on white in both themes, and identical screen computed styles before and after print emulation. Twelve viewport/scheme combinations (320, 390, 768, 1280, 1920, 2560 by light and dark) each showed 16 pads, 256 step cells, 0 px document overflow, no error banner, no console error, and no boot shell; `bun run test` reported 207 passing tests and `check_material.py src` 0 findings.

On 2026-12-10, the round-15 sequencer catch-up fix was measured with the tab-visibility harness against the production preview. Blocking the main thread for 12 s during playback at 120 BPM (8 events) produced 0 pad triggers and 3 playhead changes in the 400 ms after the block, then 10 triggers and 23 playhead changes over the next 3 s with 0 zero-delay triggers and 0 identical onsets; before the fix the same block produced 8 simultaneous triggers, all with delay 0, and 136 of 188 playhead gaps under 5 ms. A 30 ms block still produced all 8 hits in the following 2 s, and a normal 3 s baseline measured 20 playhead changes and 13 triggers. The dense-pattern evaluation filled 96 cells through the grid and measured 98.4–100 % of nominal trigger messages at 120, 300 and 20 BPM under 4x CPU, 10/10 quantized record taps, a 55 ms Stop, and reload persistence. A reported silent BPM rejection did not reproduce: 5, 19, 301, 400 and 9999 each showed 「BPM は 20〜300 の範囲で入力してください。」 with `aria-invalid="true"`. Twelve viewport/scheme combinations again rendered 16 pads and 256 step cells with 0 px overflow, no error banner, no console error and no boot shell; `bun run test` reported 210 passing tests and `check_material.py src` 0 findings.

On 2026-12-11, the round-16 tempo, touch and cascade fixes were measured in headless Chromium against the production preview. Changing BPM from 120 to 90 during playback kept the phase: the playhead continued 3→4→5→6 at 40/223/389/557/722 ms after the commit (166 ms steps) with no step 1; 120→174 continued 9→10→11 at 55/137/237/320 ms (83 ms steps) and the observed rate was 11.5 steps/s. A 3 s sample on pad A1, swiped upward from the pad, scrolled the page +241 px and sent `trigger` then `stopPad` 34 ms later (one stop message). Deleting pad A1's sample while playing left `sequenceEvents` 0, the summary `0 ヒット`, and 0 filled cells; the dialog named `r16_pad0.wav` and pad A1 and stated that the action cannot be undone. Clear named 「8件のヒット」 and project delete appended 「この操作は取り消せません。」. Twelve viewport/scheme combinations again rendered 16 pads and 256 step cells with 0 px overflow, no error banner, no console error and no boot shell; `bun run test` reported 210 passing tests and `check_material.py src` 0 findings.

On 2026-12-11, the round-17 sample-length, banner, trim and name fixes were measured in headless Chromium against the production preview. A 0.5 s WAV imported before Start audio stored `durationMs = 500` immediately; the sample select showed the file name. Start 5000 ms on that sample was rejected: the input returned to 0, `aria-invalid="true"`, and the error slot read 「開始位置はサンプルの長さより前にしてください。」; End 100 with Start 200 was rejected with 「終了位置は開始位置より後にしてください。」; End 2000 clamped to 500 in both the stored pad and the field. Three failed imports produced exactly one `.error-region` (dismiss → 0), and the hidden `role="alert"` carried the message. A 120-character project name created with `maxlength=120`, exported as an 80-character slug (92-character file name), and imported twice produced 116- and 118-character names ending 「（読み込み）」 and 「（読み込み） 2」; `CON` exported as `_con.webmpc.json`. The sample panel showed the pitch/gain/pan range line and the choke/one-shot explanation. Twelve viewport/scheme combinations again rendered 16 pads and 256 step cells with 0 px overflow, no error banner, no console error and no boot shell; `bun run test` reported 211 passing tests and `check_material.py src` 0 findings.

On 2026-12-13, the round-23 pad-state and boot-path changes were measured in headless Chromium against the production preview (Service Worker blocked, one project, one 0.5 s WAV). The pad editor's summary read 「パッドの設定（3 件変更）」 after gain 0.8, pan −0.4 and pitch 5, with three modified dots and an enabled reset; one press put all seven parameters back to 1 / 0 / 0 / 0 / — / — / one-shot-on, cleared the dots and raised a snackbar whose action button's centre hit-tested the snackbar itself (drawer open, box 49 px tall); pressing it restored 0.8 / −0.4 / 5 and the stored IndexedDB row matched. With gain 0.2 typed into the gain field, `Escape` left the drawer open, the field at 0.8 and the stored gain at 0.8. Pad faces with gain 1.0 / 0.5 / 0 / 1.5 measured bar fills of 67 / 33 / 0 / 100 % (0 px fill and an error-coloured track when muted) at 1280 x 900 and 390 x 844, and the pad's accessible name gained 「、−6 dB」 / 「、消音」 and stayed unchanged at unity. The 32-configuration matrix (16 sizes by light and dark) rendered 16 pads and 256 step cells with 0 px horizontal overflow, no clipped label, no error banner and no console error; document height equalled the viewport at every size, including 360 x 740 (747 → 740 px) and 600 x 400 / 640 x 360 (475 → 400 px, 412 → 360 px). At 120 kbps and 2× CPU the boot shell still reported `role="status"` and `failed: false` at 14 s and 16 s with the app committing at ~18 s, and a blocked bundle reached `role="alert"` with the retry focused in 0.3 s. `bun install --frozen-lockfile`, `typecheck`, `lint`, `build` (`tsc -b`), 237 tests, `docker compose config`, `check_material.py src` (0 findings) and `git diff --check` pass.

On 2026-12-13, the drop-target and error-height follow-up was measured in headless Chromium against the production preview (Service Worker blocked). For every one of the 16 pads at 390 x 844, 844 x 390, 768 x 1024 and 1280 x 900 a synthetic `dragenter`/`dragover` put a 3 px outline (`rgb(103, 80, 164)`) exactly on the pad's box — 64/64 hit-tested back to the same pad, and the card never intersected the outline (0 px² of overlap). The card read 「パッド A6 に読み込む」 with 「離すとこのパッドの音を置き換えます · 元に戻せます」, moved to the far half of the screen (`data-anchor` top and bottom both exercised), and shrank from 140 to 89 px below 560 px of height, which removed a 6 px overlap at 844 x 390. Over the pattern grid the outline disappeared and the title reverted to 「ドロップして読み込む」; a real 300 ms WAV dropped on the sixth pad still assigned `drop-test.wav` to A6 with 「「drop-test.wav」を読み込みました」 and the document stayed 900 px. While an error is shown the shell now keeps the viewport height: an unreadable drop produced 844 at 390 x 844 (861 before), 1 024 at 768 x 1024, 900 at 1280 x 900 (957 before), 390 at 844 x 390 and 640 at 360 x 640, with `.app-body` scrolling internally (390 x 844: client 653 / scroll 670; 1280 x 900: 737 / 793), the 40 x 40 dismiss button in view at every size, and the last pad reachable after one scroll; dismissing returned the previous model, including the unchanged 779 px at 320 x 568. `bun install --frozen-lockfile`, `typecheck` (`tsc -b`), `lint`, `build`, 281 tests, `docker compose config`, `check_material.py src` (0 findings) and `git diff --check` pass.

On 2026-12-13, the stage breakpoint fix was measured in headless Chromium against the production preview (Service Worker blocked). A real window reported a lone pad card with the pattern missing; at 1 279 x 761 the old build measured the pane switch `display: flex`, `.sequence-panel` `display: none`, stage columns `396px 835px` and a 761 px document with 835 px of it empty. After lowering the two-pane start from 1 280 px to 1 024 px, 21 sizes x light/dark (42 configurations) reported 0 problems: from 1 024 px up the switch is hidden, both panels are visible, the step cells are at least 24 x 24 px (26 x 24 at 1 024 x 768, 41 x 24 at 1 265 x 740, 42 x 28 at 1 280 x 800, 62 x 32 at 2 161 x 1 285) and the document equals the viewport at 1 024 x 768, 1 024 x 560, 1 100 x 800, 1 200 x 800, 1 265 x 740, 1 279 x 761, 1 280 x 600, 1 280 x 800, 1 366 x 768, 1 440 x 900, 1 920 x 1 080 and 2 560 x 1 440; below 1 024 px the switch is shown and exactly one panel is visible, with the pad card centred at 396 px between 900 px and 1 023 px. The four single-pane sizes already taller than their windows are unchanged (320 x 568 = 779, 360 x 640 = 735, 600 x 600 = 798, 900 x 600 = 656). A pad whose MIDI note is cleared showed 「MIDI 未設定」 at 65 px against a 59 px content box and wrapped into a clipped second line; the label is now 「MIDI なし」 (48 px at an 85 px pad, 44 px at 77 px) and `.pad-note` ellipsises instead of wrapping. `bun install --frozen-lockfile`, `typecheck`, `lint`, `build`, 281 tests, `docker compose config`, `check_material.py src` (0 findings) and `git diff --check` pass.

On 2026-12-13, the microphone panel's frozen `準備しています` state was reproduced and fixed, measured in headless Chromium against both the development server and the production preview (24 checks each, all passing). On the dev server, pressing `マイクから録音` moved from `1回の上限は 30 秒です。` to `録音中 2 / 30 秒` and stopping returned to the limit line, with the take stored as `マイク 1.wav` on pad A1 and a console free of errors; before the fix the same run stayed at `マイクを準備しています…` with the button disabled, the picker at `既定のマイク` alone, and one `pageerror` reading `録音を保存できませんでした。` from the released stream. With `getUserMedia` replaced by a promise that never settles, the panel kept the preparing line for 1.2 s without advice, added `いつもより時間がかかっています…` after 8 s, kept 0 px horizontal overflow at 390 x 844 and 532 x 900, and still closed from the drawer's close button. With `enumerateDevices` returning one unnamed input and a stubbed `PermissionStatus`, the picker held `既定のマイク` and the hint `入力マイクを選ぶと、ブラウザが使用の許可をたずねます。`; one `change` event after a grant turned the options into `既定のマイク`, `Fake Audio Input 1`, `Fake Audio Input 2` and removed the hint, in both builds. The microphone block measured 294 × 290 px at 532 px with the advice line in place, in light and dark. `bun install --frozen-lockfile`, `typecheck`, `lint`, `build`, 304 tests, `docker compose config`, `check_material.py src` (0 findings) and `git diff --check` pass.

On 2026-12-13, the header truncation was measured in headless Chromium against the production preview with the Service Worker blocked. With a project named 「オーディオ素材の長いプロジェクト名テスト」, the app bar's `title` slot gave the name 118 px at 390 × 844 and 88 px at 360 × 640, so the bar read `オーディ…`; the drawer's project row gave it 70 px at 360 (four characters a line). Now the bar carries `WebMPC` at 67 px below 1 024 px and the name is the stage `h1` beside the pane switch: 183 × 51 px at 390, 153 × 51 at 360, 561 × 26 at 768, with the switch fixed at 163 × 40 px and never stacking. Document height equals the viewport with the long name in both panes at 390 × 844 (844) and 412 × 915 (915), 360 × 640 reports 640 in the pattern pane and 746 in the pads pane (735 before the header row), 320 × 568 hides the brand and still fits the name in 113 × 51, and 1 024 px reports the full name in the bar with 0 px overflow. The pattern pane's scroll bound moved from `100dvh - 456px` to `100dvh - 467px` for the two-line header. The drawer row's item spaces (4/8/4 px below 420 px) took the name from 70 to 110 px at 360 and 140 at 390 with the 48 px delete target unchanged. A truncation sweep over 10 widths (320–1 280 px) × 3 panes × 4 drawer scroll positions, walking every text node with its composed ancestors, found no clipped app copy; what remains is user data under a deliberate two-line clamp (pad names, project and sample names) and a 4 px ellipsis on the step grid's pad label. `bun install --frozen-lockfile`, `typecheck`, `lint`, `build`, 319 tests, `docker compose config`, `check_material.py src` (0 findings) and `git diff --check` pass.

On 2026-12-13, the app bar's one word and three clipped labels were measured in real Chrome against the production preview with the Service Worker blocked. A sweep of 700-1 600 px never reproduced the `オーディ…` report in this environment: the button's label box always equalled its content (90 px of text in 90 px), because `m3e-button` sizes to its text and only ellipsises when a box is narrower than the paint. The label now lives in an app-owned span whose width is reserved at 7 em under `html[lang="ja"]`: 98 px at 14 px, unchanged when `MS Gothic` (1 em kana) is forced after load, where the previous box would have followed the glyphs. The pill measures 166 px and the transport 504 px at 721, 1 232 and 1 600 px, and the action no longer shrinks (`flex: 0 0 auto`), so a short bar ellipsises the project name instead. Copy changed with it: `オーディオを開始` -> `オーディオ開始`, `オーディオを再起動` -> `オーディオ再起動`, `この音をコピー`/`コピーした音を貼り付ける` -> `音をコピー`/`音を貼り付け`, and `ブラウザに保持を依頼する` -> `保持を依頼`. Those last two were real 320 px defects: in the drawer's 198 px panel content the labels measured 130 px against 136 and 144 px of text. They now measure 84 of 84 and 70 of 70. The empty screen's audio line wraps (its `オーディオを開始` was squeezed to a 69 px box on a 90 px label at 320 px). A sweep over 16 widths (320, 360, 390, 412, 430, 560, 600, 720, 721, 768, 800, 900, 1 024, 1 280, 1 440, 1 600 px) x 3 surfaces (empty screen, project stage, open drawer) x 2 locales, walking every element including shadow roots for `text-overflow: ellipsis` or `nowrap` + `hidden` with `scrollWidth > clientWidth`, reported 0 clipped labels and 0 px of horizontal document overflow. `bun install --frozen-lockfile`, `typecheck`, `lint`, `build`, 319 tests, `docker compose config`, `check_material.py src` (0 findings) and `git diff --check` pass.

On 2026-12-13, a second report that `オーディ…` was still on screen was traced to a stale bundle, and the screenshot itself identified which one was running. The tempo field's outline spans 202 px and the pill 218 px in that image, a ratio of 1.079; the fixed build measures 118 and 166 px (1.407) at every width from 768 px up. The field's 118 px flex basis fixes the pixel scale at about 1.70, which puts the reported pill at 128 px with a 60 px label box (128 minus the 40 px of wrapper padding and the 28 px of icon and gap) and four kana plus an ellipsis, and the gap between the field and the pill at 12 px, matching `.app-bar-tempo`'s 8 px margin plus the transport gap. The label's kana advance in that image works out to about 0.75 em, so eight kana paint in roughly 84 px, which an unreserved box of 60 px cannot hold. `dist/` had been built at 20:43 and the label fix landed at 20:45, so the preview artifact could not have contained the span; a tab opened before the fix and never reloaded keeps the old module after its HMR socket drops. Re-measured after rebuilding: the dev server and the production preview report a 166 px pill, a 98 px label box and `labelClip: false` at 320, 360, 390, 412, 560, 720, 721, 768, 900, 1 000, 1 024, 1 100, 1 200, 1 254, 1 262, 1 280, 1 367, 1 440, 1 536, 1 600 and 1 920 px with a project open (below 721 px the pill is the icon-only form), with 0 clipped text nodes and document width equal to the viewport everywhere; the single `scrollWidth > clientWidth` hit is the pane switch's `.visually-hidden` label, which is clipped to 1 px on purpose. Diagnosing a build from a screenshot: divide the pill's width by the tempo field's width, not by the viewport.
