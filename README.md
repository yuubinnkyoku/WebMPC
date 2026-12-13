# WebMPC

WebMPC is a local-first browser sampler for Windows Chrome, Android Chrome, touch pads, and USB MIDI controllers such as the Akai MPD218. Samples and project data are stored in IndexedDB so playback does not depend on a server.

## Target Environment

- Windows Chrome with Web MIDI enabled by default.
- Android Chrome for touch playback and project access.
- USB MIDI through an MPD218 or another class-compliant controller.
- HTTPS for production use. Tailscale Serve HTTPS is a good fit for private Tailnet access.

## Local Development

Install dependencies and start the Vite dev server:

```bash
bun install
bun run dev
```

Open the printed local URL in Chrome. Use `bun run typecheck`, `bun run build`, and `bun run lint` before shipping changes. See [docs/verification.md](docs/verification.md) for the full verification checklist.

## Basic Flow

The default interface is Japanese. These steps name the English labels so the list still reads after switching languages; the Japanese UI shows the equivalent labels.

1. Click `Start audio` (`オーディオを開始`). Chrome requires AudioContext startup from a user gesture, and WebMPC does not create one before this action.
2. Create a project.
3. Edit the project name or BPM from the project header when needed.
4. Import a WAV, MP3, or OGG sample.
5. Select a pad and assign the sample.
6. Click, tap, or use the pad keyboard shortcuts to play. The selected bank maps to `1 2 3 4`, `Q W E R`, `A S D F`, and `Z X C V`; inside the pad surface the arrow keys move between pads and Space or Enter plays the focused one. The surface is stacked like the hardware, so pad 1 (MIDI 36) is the lower-left pad.
7. Use `Stop all` if a long or gated sample needs to be silenced immediately.
8. Adjust master gain in Settings if needed.
9. Enable MIDI and grant browser permission.
10. Hit an MPD218 pad. Bank A uses notes 36-51 by default.
11. Use `Apply MPD218` in the MIDI panel if you want to restore the default note mapping.
12. Use MIDI Learn on a selected pad if your controller sends different notes.
13. Delete an assigned sample when you want to remove its IndexedDB blob and clear any pads that reference it.
14. Delete a local project when you want to remove its pads, samples, sample blobs, and sync metadata.
15. Program a pattern in the Sequence panel by clicking step cells for the visible bank. With a mouse, dragging across empty cells fills the run and dragging across filled ones clears it; `Shift` on a step raises its strength, `Alt` lowers it, and `Ctrl+Z` (or `Cmd+Z`) takes back the last step edit, including a run you just painted.
16. Click `Play` to loop the 16-step pattern at the project BPM.
17. Arm `Record` while the transport is playing to capture pad, keyboard, and MIDI hits; hits snap to the nearest 16th-note step. While Record is armed the app bar carries a red rule and the stage a ring, so the mode is visible from the pads. A pad with no sample records nothing and says so once.
18. Click `Clear` to remove every step from the project pattern.

To sample with a microphone instead of a file, open `設定とデータ` and use `入力マイク` → `マイクから録音` in the sample panel. The take is stored as a WAV on the selected pad, the chosen input is remembered, and the same notice and undo apply as for an imported file. Recording needs HTTPS or localhost. The browser asks for microphone permission when you reach for `入力マイク` (or on the first take), because until it answers the picker cannot show any input name. A take stops at 30 seconds. A waveform runs under the button while the take is arriving and stays after it is filed, drawn from the bytes that were saved, so a silent input is visible before anything is played.

## UI And Design System

The interface uses Material 3 components from `@m3e/web` with the token palette in `src/styles/material-tokens.css`. The page follows the system light or dark scheme, uses the Material type scale and shape scale, and keeps a 390 x 844 layout free of document-level horizontal overflow. The pad surface and the step matrix stay native buttons because the component suite has no data-grid primitive; both use the same tokens, state layers, and focus rings as the rest of the page.

### Language

The interface ships in Japanese and can be switched to English from `Settings` → `言語` (`Language`). The default, `自動（ブラウザ）` (`Auto (browser)`), selects Japanese when the browser reports a `ja` locale and English otherwise. The choice is stored with the other user settings in browser localStorage, and `<html lang>` follows it so line breaking, screen readers, and Japanese typography rules match the visible text.

All user-facing copy, including validation and import/export errors, comes from `src/i18n/messages.ts`. English is the source of the key set; `src/i18n/translate.test.ts` fails when a Japanese message is missing or when placeholders drift between locales.

`DESIGN.md` records the color, component, navigation, typography, and structure decisions for later changes. Icons are bundled SVG modules from `@m3e/icons`, so the app does not fetch a font or an icon CDN at runtime. The step matrix uses roving tab focus with arrow keys, `Home`, and `End`; the page also provides a skip link to the main workspace.

## Local Storage

Dexie stores projects, pads, sample metadata, sample blobs, MIDI mappings, sequence patterns, sequence events, and sync metadata in IndexedDB. Large audio blobs are not stored in React or Zustand state. Reloading the page keeps project, pad, MIDI mapping, sequence, and sample data available locally. User settings such as master gain and the interface language are stored separately in browser localStorage. Sample duration is recorded when the browser audio engine has decoded the local file. Deleting a sample removes its metadata and blob, then clears pad assignments that referenced it. Deleting a project removes its local pads, samples, sample blobs, sequence patterns, sequence events, and sync metadata.

## PocketBase Sync

PocketBase is optional. For Vite local development, set this in `.env.local`:

```bash
VITE_POCKETBASE_URL=http://127.0.0.1:8090
```

The app remains usable when PocketBase is not configured or unavailable. Manual sync sends project metadata, pad mappings, sample metadata, and sample files to PocketBase collections named `webmpc_projects` and `webmpc_samples`. Sync also attempts to prune remote sample-file records that no longer exist locally when the PocketBase Delete rule allows it. `Load remote` lists synced projects and `Restore` imports a remote project as a new local project without deleting existing local data. Local IndexedDB remains the playback source of truth. Docker Compose builds the frontend with the same-origin `/pb` endpoint and nginx proxies it to the PocketBase container, avoiding client-local `127.0.0.1` URLs and HTTPS mixed content on Tailnet devices.

Successful sync and restore operations update local sync metadata with the remote record ID, last synced time, and remote updated timestamp. Sequence patterns and events stay local and are not uploaded to PocketBase; use export/import to move a sequence between browsers or devices.

If the remote project timestamp is newer than the current local project, WebMPC does not overwrite it during `Sync now`. Use `Load remote` and `Restore` to import the newer remote copy as a separate local project.

See [docs/pocketbase.md](docs/pocketbase.md) for concrete collection fields and recommended API rules.

## Import And Export

Use the Import / Export panel to download a `.webmpc.json` project bundle. The export includes project metadata, pad mappings, sample metadata, MIDI mappings, sequence patterns and events, and sample files as data URLs. If local sample file data is missing, export fails instead of writing an incomplete bundle.

The project bundle path is covered by Vitest with fake IndexedDB so project creation, pad defaults, sample blob persistence, and export/import round trips are checked without a browser.

## Docker Compose

Build and run the frontend with PocketBase:

```bash
docker compose up --build
```

The frontend image uses the repository `bun.lock` with a pinned Bun version and fails the build if dependencies no longer match the lockfile.

Frontend: `http://localhost:8080`

PocketBase: `http://localhost:8090`

The default Docker build uses nginx's same-origin `/pb` proxy. To use a separate PocketBase host instead, set an absolute build-time URL before composing:

```bash
VITE_POCKETBASE_URL=https://pocketbase.example.ts.net docker compose up --build
```

Create the PocketBase collections before syncing:

- `users`: the default Auth collection with email/password authentication enabled.
- `webmpc_projects`: JSON fields for required `project` and `pads`, optional `samples`, plus automatic `created` and `updated` timestamps.
- `webmpc_samples`: relation or text field for `project`, text field for `sampleId`, file field for `file`, plus automatic `created` and `updated` timestamps.

The `samples` JSON field must accept an empty array so a new project can sync before audio is imported. Both sync collections need `updated` because WebMPC sorts remote records by that field. See [docs/pocketbase.md](docs/pocketbase.md) for API rules.

## Tailscale Serve HTTPS

On the machine running Docker Compose, expose the frontend privately:

```bash
tailscale serve --https=443 http://127.0.0.1:8080
```

This single HTTPS origin serves WebMPC and the proxied PocketBase API under `/pb`. Port `8090` can remain host-local except when direct PocketBase administration is needed. Use the HTTPS Tailnet URL in Chrome; HTTPS is important for reliable browser permission behavior around MIDI and PWA features.

## Proxmox LXC Notes

- Use a Debian or Ubuntu LXC with Docker enabled.
- Store `pocketbase_data` on persistent storage.
- Keep the service private to your Tailnet unless you intentionally publish it.
- USB MIDI is normally connected to the client browser device, not the server.

## Android Chrome Notes

Android Chrome works well for touch pads and local project storage. Web MIDI support on Android varies by device and USB mode, so keep on-screen pads available. Use HTTPS for the served app.

The app includes a PWA manifest and service worker setup through Vite PWA. The manifest launches at `/` with `/` scope, and the generated service worker precaches the app shell plus the public `sample-worklet.js` asset so the AudioWorklet script remains available from the installed app cache. Install behavior depends on Chrome, HTTPS, and the current service worker cache; local IndexedDB remains the source of saved projects and samples.

## Known Limitations

- AudioWorklet is used when Chrome can load it; AudioBufferSourceNode remains as a compatibility fallback.
- PocketBase conflict resolution is basic and manual-sync-first.
- Export is JSON with embedded data URLs rather than a zip archive.
- Web MIDI access is requested from a gesture and belongs to the session: after a reload, `MIDI を有効化` in the app bar reconnects the controller without opening the settings drawer.
- Sequencing is a single 16-step, 16th-note pattern per project.
- Recording quantizes pad, keyboard, and MIDI hits to the nearest step; note-off length and unquantized capture are not implemented, and there is no metronome.
- Sequence data is stored locally and included in export/import, but is not uploaded to PocketBase.

## Troubleshooting

- No sound: click `Start Audio`, confirm the pad has an assigned sample, and check the error banner for any sample load failure.
- MIDI missing: use Windows Chrome, click `Enable MIDI`, and grant browser permission.
- MPD218 pads mismatch: select a pad, click `MIDI Learn`, then hit the physical pad.
- Sync unavailable: check `VITE_POCKETBASE_URL`, PocketBase auth, and collection names.
- Reload lost data: confirm the same browser profile is being used and IndexedDB or localStorage was not cleared.
