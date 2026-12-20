# Release packaging (Linux AppImage, macOS, Windows) + in-app update check

Status: approved (human partner answered the update-button question: "Both").

## Intent

Ship tagged builds (`release-X.Y.Z`, semver) from GitHub Actions for Linux
(AppImage), macOS (unsigned) and Windows, with AI-written release notes, and
tell users inside the app when a newer build exists.

## Scope

1. Semver discipline: `package.json`, `docs/guide/workspace.json`, git tag
   `release-X.Y.Z` must agree; MAJOR when workspace/source-of-truth format
   changes, MINOR for features, PATCH for fixes. Existing `last_client` gate
   in `workspace.json` already blocks an older client from opening a newer
   workspace — keep it; SQLite index stays disposable (rebuilt from files).
2. Packaging config with `electron-builder` (devDependency):
   - Linux: `AppImage` only (x64).
   - macOS: `dmg` + `zip`, ad-hoc/unsigned (no Apple Developer ID);
     README documents quarantine (`xattr -dr com.apple.quarantine`) /
     right-click → Open.
   - Windows: `nsis` installer (x64).
   - `extraResources`: `core/target/release/baseless-core[.exe]` →
     `resources/baseless-core[.exe]`, `docs/guide` → `resources/guide`.
   - `resolveCoreBin(appDir)` checks `process.resourcesPath/baseless-core`
     (and `.exe` on win32) when `app.isPackaged` before the dev paths.
   - Product name `Baseless`, appId `com.ksiggaard.baseless`, icon from
     `electron/assets/icon.{png,ico}`.
3. `.github/workflows/release.yml`:
   - trigger: `push.tags: ['release-*.*.*']`.
   - job `release`: verify tag matches `package.json` version (semver);
     compute previous `release-*` tag; run tests; generate notes: call an
     LLM (secret e.g. `OPENAI_API_KEY`) with commit log `prev..HEAD`,
     fallback to `gh release notes --generate-notes` when absent; create
     GitHub Release (draft=false after artifacts, or draft then publish).
   - matrix `build` (`ubuntu-22.04`, `macos-latest`, `windows-latest`):
     setup Node 22 + Rust stable; `cargo build --release`; `npm ci`;
     `npx electron-builder --publish never` with the platform flag; upload
     artifacts (AppImage + `.sha256`/`SHA256SUMS.txt`, `.dmg`, `.exe`,
     `latest*.yml` if produced); release job attaches them to the release.
4. In-app update check (`electron/update-check.js`, pure helpers testable):
   - `GET https://api.github.com/repos/ksiggaard/baseless/releases/latest`
     with `User-Agent: Baseless/<version>`; pick the newest release tag
     matching `release-*.*.*`; compare semver (`isNewerSemver`, with
     prerelease rule); return `{ current, latest, url, assets }`.
   - Run at app start (after window ready, non-blocking, timeout ~5 s,
     silent failure offline) and on demand from Settings → About ("Check for
     updates" button + result text; when newer: prominent "Update to X.Y.Z"
     button).
   - Renderer exposes no new protocol command; IPC `updates:check` wraps the
     fetch (keeps renderer sandboxed from network/CORS).
   - "Build ID" verification: release publishes `SHA256SUMS.txt`; the update
     UI shows the SHA-256 of the asset for the current platform and the
     release tag; the primary button ("Download update") fetches the platform
     asset, compares its SHA-256 against `SHA256SUMS.txt` before saving and
     opening it (revealing it in the file manager), and a secondary link
     opens the GitHub release page in the browser as a fallback ("Both").
   - The startup check never steals focus; it only surfaces in Settings →
     About (plus a subtle dot/badge is out of scope unless asked).
5. Docs: README "Releases" section (platform artifacts, unsigned macOS
   note, AppImage usage `chmod +x`), guide `06-workspace.md` Settings About
   mention of update check, ADR for release/packaging + update strategy,
   version bump.

## Non-goals

- No code signing / notarization (macOS unsigned as requested; Windows NSIS
  unsigned).
- No Flatpak/deb/rpm in v1.
- No in-place auto-replace of the running AppImage (button opens downloaded
  release asset / release page; electron-updater deferred).
- No new protocol commands or on-disk format changes.

## Verification

- TS tests for semver comparison, release-tag parsing, update decision and
  checksum comparison (`test/update-check.test.ts`).
- Workflow YAML validated by a pre-release dry run (not executable locally
  without GitHub), plus a local electron-builder `--dir` unpacked build on
  Linux to confirm core + guide end up under `resources/`.
- Full TS + Rust suites, typecheck, `node --check`, app launch.
