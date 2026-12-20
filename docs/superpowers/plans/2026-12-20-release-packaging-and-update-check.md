# Release Packaging & Update Check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship tagged builds (`release-X.Y.Z`, semver) for Linux (AppImage), macOS (unsigned) and Windows via GitHub Actions with AI-written release notes, and tell users in-app when a newer build exists, verified by SHA-256.

**Architecture:** Pure semver/tag/release-decision helpers in `electron/update-check.js` (node:test-tested, no DOM/network) + a thin fetch wrapper used by `electron/main.js` IPC (`updates:check`, `updates:download`, `updates:open`); renderer shows the result in Settings → About with a startup check that never steals focus. Packaging via `electron-builder` (`extraResources` for the core binary + guide). Release workflow `.github/workflows/release.yml` on `release-*.*.*` tags with a build matrix and an LLM release-notes job (secret `OPENAI_API_KEY`, fallback to `gh release notes --generate-notes`).

**Tech Stack:** Node 22, Electron 45, electron-builder 26, Rust stable, Node test runner + tsx, vanilla JS renderer, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-20-release-packaging-and-update-check-design.md`

## Global Constraints

- Semver: `package.json`, `docs/guide/workspace.json`, git tag `release-X.Y.Z` agree. Version bump in this change: `0.1.54` → `0.2.0` (new user-facing feature). MAJOR for workspace format changes, MINOR for features, PATCH for fixes.
- No code signing/notarization; macOS ad-hoc unsigned, Windows NSIS unsigned.
- No in-place auto-replace; no Flatpak/deb/rpm; no new protocol commands or on-disk format changes.
- Linux artifact: AppImage x64 only. macOS: dmg + zip. Windows: nsis x64.
- Product name `Baseless`, appId `com.ksiggaard.baseless`.
- Package manager: npm (`npm ci` in CI). No new runtime dependencies; `electron-builder` is a devDependency.
- TDD mandatory: failing test first, watch it fail for the right reason, minimal code, full suites green.
- Do not commit `samples/**` working-tree changes or `.superpowers/`.

## Review Focus

- **Duplicate startup checks / overlapping IPC**: startup check runs once per app launch; clicking "Check for updates" while a check is in flight returns the same in-flight result instead of firing a second request.
- **Offline / non-2xx / malformed GitHub response**: update check must resolve to a quiet "could not check" state, never throw or show an error toast at startup.
- **Semver comparison with prereleases and `v`/`release-` prefixes**: `0.2.0` > `0.2.0-rc.1` > `0.1.99`; tag parsing rejects `release-foo`; build metadata ignored.
- **Checksum mismatch during download**: file must not be opened or moved into place if its SHA-256 does not match `SHA256SUMS.txt`.
- **Packaged core resolution**: `resolveCoreBin` finds `resources/baseless-core` (and `.exe` on Windows) when packaged, dev paths still win/fallback in dev.
- **Missing LLM secret in release workflow**: release still publishes with fallback generated notes; tag/version mismatch fails the release before building.

## Tasks

### Task 1: Pure update-check helpers + tests (`electron/update-check.js`)

**Files:**
- Create: `electron/update-check.js`, `electron/update-check.d.ts`
- Test: `test/update-check.test.ts`

**Interfaces:**
- Produces: `parseSemver(s) -> {major,minor,patch,prerelease:string[]} | null`; `compareSemver(a,b) -> -1|0|1`; `isNewerSemver(a,b) -> boolean`; `parseReleaseTag(tag) -> string|null` (accepts `release-X.Y.Z[-pre]` and optional `v` prefix, returns `X.Y.Z[-pre]`); `pickUpdate({current, releases}) -> { latest, newer, url, assets, notes, publishedAt } | { latest:null, newer:false }`; `platformAssetName(platform, version) -> string` (linux `Baseless-<v>.AppImage`, darwin `Baseless-<v>.dmg`, win32 `Baseless Setup <v>.exe`); `checksumForAsset(shaFileText, assetName) -> string|null`; `verifyChecksum(actualHex, expectedHex) -> boolean`; `isGithubReleasesPayload(obj) -> boolean`.

- [ ] Step 1: Write failing `test/update-check.test.ts` with node:test cases:
  - semver ordering incl. prerelease (`0.2.0` > `0.2.0-rc.1` > `0.1.99`, `0.2.0-beta.2` > `0.2.0-beta.1`, build metadata ignored, invalid strings null).
  - `parseReleaseTag`: `release-0.2.0` → `0.2.0`, `release-v0.2.0-rc.1` → `0.2.0-rc.1`, `release-foo` → null, `v0.2.0` → null.
  - `pickUpdate`: current `0.1.54`, latest `release-0.2.0` → `newer:true, latest:"0.2.0"`; latest equals current → `newer:false`; older → `newer:false`; malformed/empty payload → `{latest:null,newer:false}`.
  - `platformAssetName` per platform; `checksumForAsset` parses `sha256sum` format (`<hex>  <name>` and `<hex> *<name>`); `verifyChecksum` case-insensitive, false on mismatch/null.
- [ ] Step 2: Run `node --test --import tsx test/update-check.test.ts` → FAIL (module not found).
- [ ] Step 3: Implement `electron/update-check.js` (pure JS, ESM) and `.d.ts`.
- [ ] Step 4: Run test → PASS.
- [ ] Step 5: Commit `feat(update): pure semver, release-tag, update-decision and checksum helpers`.

### Task 2: Main-process update check + download IPC

**Files:**
- Modify: `electron/main.js` (import helpers; add `updates:check`, `updates:open`, `updates:download`; startup check after window ready; extend `resolveCoreBin` usage by editing `electron/core-client.js` for packaged path)
- Modify: `electron/core-client.js`
- Test: `test/update-check.test.ts` (add `resolveCoreBinCandidates(appDir, env, platform, resourcesPath)` in `core-client.js`? Keep pure: export `coreBinCandidates({ appDir, env, platform, resourcesPath, packaged })` from `core-client.js` and test it in `test/core-client.test.ts`).

**Interfaces:**
- `electron/core-client.js`: export `coreBinCandidates({ appDir, env = process.env, platform = process.platform, resourcesPath = process.resourcesPath, packaged = false }) -> string[]`; `resolveCoreBin(appDir)` uses it.
- `electron/main.js`: `checkForUpdates({ fetchImpl, repo, current, timeoutMs }) -> { ok, current, latest, newer, url, assets, notes }` — exported? main.js has side effects on import, so put the network function in `electron/update-check.js` as `checkGithubRelease({ fetchImpl, repo, current, timeoutMs })` (testable with injected fetch) and call it from `main.js`.
- IPC: `updates:check` → result; `updates:open` (opens release url via shell.openExternal, https only); `updates:download` `{ url, name, sha256 }` → downloads to `app.getPath("downloads")`, verifies SHA-256 against expected from `SHA256SUMS.txt` fetched from the same release, returns `{ ok, path }` or `{ ok:false, error }`; `updates:reveal` shows file in folder (`shell.showItemInFolder`).
- Startup: after `createWindow`/`openRoot`, `checkGithubRelease(...).then(r => { latestUpdate = r; if (win) win.webContents.send("updates:available", r); })` catching all errors silently.

- [ ] Step 1: Add tests to `test/update-check.test.ts` for `checkGithubRelease` with fake fetch: 200 releases array picks newest valid `release-*` semver; non-2xx → `{ok:false}`; network throw → `{ok:false}`; timeout/abort → `{ok:false}`; missing token not needed (public API; use User-Agent `Baseless/<current>`). Add `test/core-client.test.ts` for `coreBinCandidates` packaged vs dev and `.exe` on win32.
- [ ] Step 2: Run both → FAIL.
- [ ] Step 3: Implement `checkGithubRelease` in `update-check.js`, `coreBinCandidates`/`resolveCoreBin` in `core-client.js`, wire IPC + startup check in `main.js`, preload `checkForUpdates: () => ipcRenderer.invoke("updates:check")`, `openUpdateUrl`, `downloadUpdate`, `onUpdateAvailable`, `revealUpdate`.
- [ ] Step 4: Run tests → PASS; `node --check electron/main.js electron/core-client.js electron/preload.cjs`.
- [ ] Step 5: Commit `feat(update): GitHub release check IPC, download+checksum, packaged core bin path`.

### Task 3: Settings → About update UI

**Files:**
- Modify: `electron/renderer/app.js` (Settings About card: current version, "Check for updates" button, status text, when newer: "Update to X.Y.Z" primary button + "Open release page" link, shows asset SHA-256 short + verified state; listen `api.onUpdateAvailable` to update state quietly), `electron/renderer/styles.css` (small `.update-*` styles reusing welcome-card look), `electron/renderer/update-ui.js`? Keep pure helper in `update-check.js` for `updateLabel`/`shortChecksum(hex)` if needed — add `shortChecksum(hex) -> first 12 chars` test.
- Test: `test/update-check.test.ts` adds `shortChecksum` test.

- [ ] Step 1: failing test for `shortChecksum`.
- [ ] Step 2: FAIL.
- [ ] Step 3: implement + UI wiring; `api.checkForUpdates?.()`; `state.update = { status: "idle"|"checking"|"current"|"available"|"error"|"downloading"|"downloaded", info, error, path }`; render in About card; never auto-focus; startup push sets state quietly.
- [ ] Step 4: `node --check electron/renderer/app.js`, `npm run typecheck`, tests PASS.
- [ ] Step 5: Commit `feat(update): update check in Settings → About with download+verify and release link`.

### Task 4: electron-builder packaging config

**Files:**
- Modify: `package.json` (add `"build"` config + scripts `dist` / `dist:linux`; devDependency `electron-builder`; version `0.2.0`)
- Modify: `electron/main.js` if needed for `process.resourcesPath` (already via core-client)
- Modify: `README.md` (Releases section: Linux AppImage `chmod +x`, macOS unsigned quarantine note, Windows)
- Test: local `npx electron-builder --linux AppImage --x64 --publish never` (after `npm i -D electron-builder` and `cargo build --release`), verify `dist/*.AppImage` exists and unpacked `dist/linux-unpacked/resources/baseless-core` + `resources/guide/workspace.json` exist.

- [ ] Step 1: `npm i -D electron-builder` (lockfile changes).
- [ ] Step 2: Add `build` config: `appId`, `productName`, `files` (`electron/**`, `package.json`, `node_modules/**` production deps, `docs/guide` excluded from asar? use `extraResources`), `extraResources`: `{ from: "core/target/release/baseless-core", to: "baseless-core" }` (per-platform `--win` uses `.exe` — configure with `${ext}`? electron-builder does not expand; use `extraResources` with `from: "core/target/release"`, `filter: ["baseless-core", "baseless-core.exe"]`, `to: "."`), guide `{ from: "docs/guide", to: "guide" }`; linux `target: AppImage`, `category: Utility`; mac `target: [dmg, zip]`, `identity: null`; win `target: nsis`; `directories.output: dist`.
- [ ] Step 3: `npm run build:hljs` not needed (bundle committed); build Linux AppImage locally, inspect unpacked resources; check AppImage file type; remove `dist/` afterwards (gitignored).
- [ ] Step 4: README Releases section.
- [ ] Step 5: Commit `build(packaging): electron-builder config for Linux AppImage, macOS dmg/zip and Windows nsis`.

### Task 5: GitHub Actions release workflow + notes script

**Files:**
- Create: `.github/workflows/release.yml`
- Create: `scripts/release-notes.mjs` (reads `PREV_TAG..TAG` commit log via `git log`, builds prompt, calls OpenAI chat completions if `OPENAI_API_KEY` set, else falls back to GitHub generated notes JSON from env `GITHUB_GENERATED_NOTES` or simple grouped commit list; outputs markdown to stdout/file) + test `test/release-notes.test.ts` for `groupCommits` pure function.
- Create: `scripts/check-release-tag.mjs` (verifies tag `release-X.Y.Z` equals package.json version; test in `test/release-notes.test.ts`).
- Create: `docs/adr/0015-release-packaging-and-update-check.md` + index row.
- Modify: `docs/guide/docs/06-workspace.md` (About card: update check), `docs/guide/workspace.json` version `0.2.0`.

- [ ] Step 1: failing tests for semver/release-tag checks in `scripts/release-notes.mjs` exports (`parseCommitLines`, `groupCommits`, `buildNotesPrompt`) and `matchReleaseTag`.
- [ ] Step 2: FAIL.
- [ ] Step 3: implement scripts + workflow YAML: on `push.tags: ["release-*.*.*"]`; job `notes` (checkout fetch-depth 0, setup-node 22, verify tag, generate notes via script with `OPENAI_API_KEY`, upload notes artifact); job `build` matrix (`ubuntu-22.04` linux, `macos-latest` mac, `windows-latest` win) with setup-node/rust, `cargo build --release`, `npm ci`, `npx electron-builder --publish never`, `sha256sum`/`shasum -a 256` → `SHA256SUMS.txt` per platform (merged in release job), upload artifacts; job `release` needs both, downloads artifacts, creates GitHub Release with notes + all assets via `gh release create`.
- [ ] Step 4: Validate YAML (node yaml? python `yaml.safe_load`), run `node scripts/release-notes.mjs` against local git log (dry run) and `node --test test/release-notes.test.ts`.
- [ ] Step 5: Docs (README, guide, ADR-0015, version 0.2.0), commit `ci(release): tag-triggered Linux/macOS/Windows builds with AI release notes`.

### Task 6: Final verification

- [ ] `npm run test:ts`, `cargo test --manifest-path core/Cargo.toml`, `npm run typecheck`, `node --check electron/renderer/app.js`, `node --check electron/main.js`, `node --check electron/update-check.js`, `node --check scripts/release-notes.mjs`.
- [ ] Launch app: `BASELESS_ROOT=$(pwd)/samples/acme npm start -- --prod` (release core built), confirm no errors.
- [ ] Final whole-branch review via subagent; fix Critical/Important; commit.
