# ADR-0015: Tag-driven releases (AppImage / unsigned dmg / NSIS), semver and in-app update check

- **Status:** accepted
- **Date:** 2026-12-20
- **Deciders:** Kasper (project owner)

## Context

The repo is public on GitHub. Users need downloadable builds per platform and
a way to learn that a newer build exists. Changes can affect people's notes
(workspace format), so releases are semver: MAJOR for a breaking workspace or
source-of-truth format change, MINOR for features, PATCH for fixes.
`workspace.json` `last_client` already refuses to open a workspace written by
a newer app. No signing credentials exist (no Apple Developer ID, no Windows
certificate).

## Decision

- **Tag trigger**: `release-X.Y.Z` must equal `package.json` `version`
  (`scripts/release-notes.mjs --verify-tag` fails the run otherwise).
  `docs/guide/workspace.json` version follows the app version.
- **Linux distribution**: **AppImage** (x64) only for v1. Portable, no
  install, no root; Flatpak/deb/rpm deferred.
- **macOS**: `dmg` + `zip`, ad-hoc signed via electron-builder's built-in
  `identity: "-"` signing with `CSC_IDENTITY_AUTO_DISCOVERY=false`; the release
  workflow verifies the ad-hoc signature on the unpacked app and on the app
  inside both `.dmg` and `.zip` before writing `SHA256SUMS.txt`; README
  documents quarantine (`xattr -dr com.apple.quarantine`) / Right-click →
  Open. **Windows**: NSIS installer (x64), unsigned.
- **Packaging**: `electron-builder` config in `package.json` `build`;
  `extraResources` ships `core/target/release/baseless-core[.exe]` →
  `resources/baseless-core[.exe]` and `docs/guide` → `resources/guide`.
  `coreBinCandidates`/`resolveCoreBin` check `resources/` when packaged
  (`app.asar`) before the dev `core/target` paths.
- **Workflow** `.github/workflows/release.yml`: job `prepare` verifies the
  tag, computes the previous `release-*` tag, collects notes (see ADR-0016 —
  previously an LLM via `OPENAI_API_KEY`, now committed
  `docs/releases/<version>.md` with a grouped-commit fallback) and uploads
  them; job `build` matrix
  (ubuntu-22.04, macos-latest, windows-latest) builds the core + electron-
  builder and writes `SHA256SUMS.txt`; job `release` merges checksums and
  creates the GitHub Release with all assets + notes.
- **In-app update check**: `electron/update-check.js` pure helpers
  (`parseSemver`, `compareSemver`, `isNewerSemver`, `parseReleaseTag`,
  `pickUpdate`, `platformAssetName`, `checksumForAsset`, `verifyChecksum`,
  `shortChecksum`, `checkGithubRelease`). Main polls
  `GET https://api.github.com/repos/ksiggaard/baseless/releases` once at
  startup (silent, ~5 s timeout, never throws, never steals focus) and on
  demand via IPC `updates:check`/`updates:download`/`updates:reveal`. The
  renderer shows a quiet block in **Settings → About**: current state,
  "Check for updates", and when newer: `Update to X.Y.Z` (downloads the
  platform asset, verifies SHA-256 against the release's `SHA256SUMS.txt`
  before saving to `Downloads/baseless-update/` and reveals it) plus a
  `Release page` link. No new protocol commands.

## Consequences

- Positive: no signing accounts required; one workflow publishes all three
  platforms; updates are verifiable (checksum) and non-intrusive; AppImage
  needs no packaging infrastructure.
- Negative: macOS/Windows users see OS security warnings; no in-place
  auto-replace (the user runs the downloaded AppImage/installer); AI notes
  depend on a repo secret and fall back to plain grouped notes.
- Invariants: tag/version equality is enforced in CI; a checksum mismatch
  discards the download; offline startup resolves quietly.

## Alternatives considered

- **Flatpak** — sandboxing/permissions and portal access to arbitrary
  workspace folders are a big lift; deferred.
- **deb/rpm** — easy to add later; not portable enough alone.
- **In-place auto-update (electron-updater)** — AppImage/Windows workable but
  macOS requires signing; deferred.
- **Opening the release page only** — simpler, but the "build ID" check is
  meaningless; we ship both (download+verify primary, release page fallback).

## Update (0.2.47): in-place AppImage update

The old flow only downloaded and verified the new build into
`Downloads/baseless-update/`; nothing replaced the running app, so it never
updated. On Linux AppImage (Electron sets `APPIMAGE` to the running file),
after the verified download `updates:download` now calls
`appimage-update.js::installAppImageUpdate` — copies the verified file next
to the running AppImage as `<target>.new`, keeps the executable bit and
renames it over the target (the running process keeps its old inode; the
next launch is the new version). If the target directory is not writable the
download still succeeds with `applied: false`/`applyError`. A new IPC
`updates:apply` relaunches the replaced AppImage (`app.relaunch({execPath:
APPIMAGE})` + `app.exit(0)`); the About panel shows **Restart & update**
when `canApply`. macOS/Windows are unchanged (Show in folder; run the
downloaded file). Pure helpers `appImageTarget`, `installAppImageUpdate`,
`relaunchPlan` are tested in `test/appimage-update.test.ts`.

## Update (0.2.50): in-place macOS update via zip

macOS users previously had to mount the downloaded `.dmg`, drag Baseless.app
to Applications and clear Gatekeeper quarantine on every release. The update
check now downloads `Baseless-<version>.zip` on macOS (the dmg stays as a
manual-install asset). `electron/macos-update.js` holds pure helpers:
`macAppBundlePath` derives the enclosing `.app` from `process.execPath`,
`macRelaunchPlan` supplies the `app.relaunch` plan, and `installMacUpdate`
extracts the verified zip with `/usr/bin/ditto -x -k`, locates the `.app`,
strips `com.apple.quarantine` with `xattr -dr`, stages the bundle next to the
installed app (`Baseless.app.new`), swaps it into place with a rename and
rollback, and cleans up the temporary extraction directory. `updates:download`
applies it immediately like Linux AppImage updates, and `updates:apply`
relaunches into the replaced bundle. If the installed app directory is not
writable (e.g. running from a mounted dmg), the download still succeeds with
`applied: false`/`applyError` and the zip remains as a manual fallback.
Helpers are tested in `test/macos-update.test.ts`; no signing credentials are
required because the app remains ad-hoc unsigned.

## Update (Windows): in-app installer update

Windows previously saved the verified NSIS installer to
`Downloads/baseless-update/` and required the user to run it manually.
`electron/windows-update.js` adds `installWindowsUpdate`: after the verified
download, `updates:download` marks the update `canApply: true` on Windows, and
`updates:apply` launches the installer detached with `/S --updated
--force-run` and exits the running app. The assisted per-user NSIS installer
reads its previous install location from the registry, replaces the files
silently, and reopens Baseless when done; `--updated` preserves user data and
lets the running app close cleanly, and `--force-run` performs the relaunch.
The downloaded installer stays in `Downloads/baseless-update/` as a manual
fallback (for example if a per-machine installation triggers UAC and the
user cancels it). Helpers are tested in `test/windows-update.test.ts`.

## Update (0.2.67): macOS arm64 only

macOS releases are now Apple silicon (arm64) only. The workflow builds macOS
on an explicit `macos-15` arm64 runner with `--arm64`, `package.json` restricts
the `dmg` and `zip` targets to `arm64`, and `platformAssetName` refuses the
`x64` macOS architecture so Intel Macs are not offered a download. Linux and
Windows remain x64.

## Update (0.2.78): ad-hoc macOS signing

macOS builds have no Apple Developer ID certificate. `package.json` uses
electron-builder's built-in ad-hoc signing identity (`build.mac.identity:
"-"`) with `hardenedRuntime: false`; the release workflow sets
`CSC_IDENTITY_AUTO_DISCOVERY=false` so electron-builder does not look for or
require a signing identity. electron-builder signs the packaged app (including
nested helpers/frameworks in the proper order) before creating the `.dmg` and
`.zip`, so both archives contain the ad-hoc signed bundle.

After electron-builder, the macOS workflow step **Verify macOS ad-hoc
signature** runs `codesign --verify --deep --strict --verbose=2` on the
unpacked `Baseless.app`, mounts the `.dmg` and verifies the app inside it, and
extracts the `.zip` with `ditto` and verifies the app inside it. This runs
before `Write SHA256SUMS.txt`, so checksums are always generated after signing
and verification. A custom `afterPack` `codesign --deep` hook and a post-build
re-signing step were rejected because they duplicate electron-builder's own
nested signing flow and, when run after packaging, cannot alter the already
built `.dmg`/`.zip` artifacts. This is ad-hoc local signing only; it does not
notarize the app or remove Gatekeeper's first-launch warning.
