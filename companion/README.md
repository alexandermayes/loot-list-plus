# LootList+ Companion

Desktop app that syncs loot data between the LootList+ web app and the WoW addon.

Electron 43 + React 18, bundled with electron-vite and packaged with
electron-builder.

## Layout

```
src/main/       main process — window, tray, IPC, sync engine, WoW folder discovery
src/preload/    context bridge (exposes a narrow `window.companion` API)
src/renderer/   React UI
assets/         app + tray icons
out/            build output (gitignored)
release/        packaged installers (gitignored)
```

The preload script deliberately exposes individual `ipcRenderer.invoke` wrappers
rather than the `ipcRenderer` module — Electron 29 made passing the module over
`contextBridge` an error, and the narrow surface is the safer pattern regardless.

## Which file it syncs

People often have several WoW versions and accounts on one computer. Each pass
syncs the `LootListPlus.lua` that was saved last, across all of them (see
`WowFinder.findSyncFile`).

## Data written for the addon

The sync engine writes `LootListPlusDB.profiles.Default.guildData` into the
addon's SavedVariables file. The formatting lives in
`src/main/addon-format.ts`, with tests in `src/main/__tests__` that run in the
root vitest suite (`npx vitest run companion/src/main/__tests__` from the repo
root).

- `items` uses integer keys (`[20928] = { ... }`): the addon looks items up
  by number.
- Each member's `items` and `itemRanks` use string keys (`["20928"]`): the
  addon reads them with `tostring`. `items` holds the highest rank for each
  item, and `itemRanks` lists every rank, highest first, for a raider who
  listed an item more than once.
- Parsing and rewriting the file keeps integer keys as integers and string
  keys as strings, so data the addon wrote (such as `lootHistory`) is not
  changed.

Each sync pass reads the pending awards and attendance, sends attendance and
then awards, downloads guild data, and then writes guild data and removes only
the pending entries the server accepted in a single file write. If the
download fails nothing is written, and the pending data is sent again on the
next pass.

Rejected entries are classified by HTTP status: 400, 404 and 422 are
permanent (the server will never take that entry as it is), everything else
(401, 403, 429, any 5xx, a network failure) is transient and is simply sent
again on the next pass. Permanent rejections are counted per entry in
`stuck-entries.json` in the Electron userData folder. After 3 of them the
entry is parked: it stays in the SavedVariables file but the companion stops
sending it, and the status line, the tray and the Sync status tab say how
many entries are parked. "Clear stuck entries" (tray menu or the Sync status
tab) removes the parked entries from the file after appending them to
`cleared-entries.jsonl` in the same folder, so nothing is lost without a
copy. Nothing is added to the entries in the SavedVariables file itself,
because the addon's export string carries every field of every pending entry
and a companion field would ride along into it. The caveat below applies to
clearing too: do it while WoW is closed, or the game writes its own copy of
the file back at logout.

WoW owns the SavedVariables file while the game is running and overwrites it
at logout or `/reload`, so data the companion writes reaches the addon when it
is written while WoW is closed.

## Develop

```bash
cd companion
npm install
npm run dev
```

`npm run dev` starts electron-vite's dev server and opens the app against it.
The renderer URL is passed through `ELECTRON_RENDERER_URL`, so the port isn't
pinned.

Requires **Node 22.12+** — Electron 43's toolchain (`@electron/get`,
`@electron/rebuild`) declares that floor. The web app in the repo root still
builds on Node 20; these are independent.

## Build and run locally

```bash
npm run build        # emits out/{main,preload,renderer}
npx electron .       # run the built app
```

The first `npx electron .` downloads the ~100MB platform binary. Electron 42
stopped doing this at `postinstall`, so it happens on first run instead.

## Package installers

```bash
npm run package:mac      # dmg + zip
npm run package:win      # nsis installer + portable exe
npm run package:linux    # AppImage
```

Output lands in `release/`. electron-builder only builds for the platform you're
on — a full cross-platform set comes from CI.

## Cutting a release

Releases are built by `.github/workflows/release-companion.yml` on three runners
(macOS, Windows, Linux) and land as a **draft** GitHub Release. The macOS leg
produces both Apple Silicon and Intel builds.

1. Bump the version in `companion/package.json`, then refresh the lockfile so
   they agree:
   ```bash
   cd companion && npm install --package-lock-only
   ```
2. Commit, merge to `main`.
3. Tag and push:
   ```bash
   git tag companion-v1.1.0
   git push origin companion-v1.1.0
   ```
4. Review the draft release on the Releases page, then publish it.

The tag version must match `package.json` — electron-builder names artifacts
from `package.json`, so the workflow fails fast on a mismatch rather than
shipping files that disagree with the tag.

You can also run the workflow manually (**Actions → Release Companion → Run
workflow**) to test packaging without tagging; it drafts a release at the
current `package.json` version.

Both Mac architectures are cross-built on the one arm64 runner. GitHub's Intel
runner (`macos-13`) is retired — a job targeting it sat queued for 75 minutes
while every other leg finished, which would stall every release. Cross-building
is safe here because `fsevents`, the only native dependency, ships prebuilt
binaries for both architectures, so there is nothing for `@electron/rebuild` to
compile.

## Code signing

**Builds are currently unsigned.** They install and run, but:

- **macOS** — Gatekeeper refuses the app on first open. Right-click → **Open** →
  **Open**, once.
- **Windows** — SmartScreen shows "Windows protected your PC". **More info** →
  **Run anyway**.

The workflow already has the signing paths wired; adding these repo secrets
activates them with no workflow edit:

| Secret | Purpose |
| --- | --- |
| `CSC_LINK` | base64-encoded Apple Developer ID `.p12` |
| `CSC_KEY_PASSWORD` | password for that `.p12` |
| `APPLE_ID` | Apple ID used for notarization |
| `APPLE_APP_SPECIFIC_PASSWORD` | app-specific password for that Apple ID |
| `APPLE_TEAM_ID` | Apple Developer team id |
| `WIN_CSC_LINK` | base64-encoded Windows code-signing `.pfx` |
| `WIN_CSC_KEY_PASSWORD` | password for that `.pfx` |

macOS notarization turns on only when both `APPLE_ID` and `CSC_LINK` are
present. Without `CSC_LINK`, `CSC_IDENTITY_AUTO_DISCOVERY` is forced to `false`
so electron-builder can't adopt an unrelated identity from the runner keychain.

## Auto-update

Not implemented. The `publish` block in `package.json` points at this repo and
the workflow uploads electron-builder's `latest*.yml` metadata alongside the
installers, so wiring `electron-updater` later is a small change rather than a
restructure.

Worth knowing: macOS auto-update requires a signed app, so signing is the real
prerequisite.

## Platform support

macOS 12+ (Electron 38 dropped macOS 11), Windows 10+, and mainstream Linux
desktops.

Linux ships as AppImage only. A `.deb` needs a `Name <email>` maintainer in the
package metadata, and there's no contact address to put there yet — adding
`build.linux.maintainer` and putting `"deb"` back in `build.linux.target` is all
it takes.

`build.linux.executableName` is set to `lootlistplus-companion` deliberately.
electron-builder derives a filename from `productName`, and the `+` in
"LootList+ Companion" is rejected as unsafe for file paths, which fails the
AppImage build. Setting the executable name explicitly keeps the `+` in the
user-visible product name.
