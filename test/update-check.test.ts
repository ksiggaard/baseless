import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  parseSemver, compareSemver, isNewerSemver, parseReleaseTag, pickUpdate,
  platformAssetName, checksumForAsset, verifyChecksum, shortChecksum,
  updatePercent, formatUpdateProgress,
} from "../electron/update-check.js";
import { isInsideDir } from "../electron/node-paths.js";
import { readRendererSource } from "./renderer-source.ts";

test("update-check.js stays renderer-safe: no node: imports (renderer imports it for shortChecksum)", () => {
  const src = readFileSync(new URL("../electron/update-check.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /from\s+["']node:/, "node: modules cannot be resolved in the sandboxed renderer");
  assert.doesNotMatch(src, /\brequire\s*\(/, "no CommonJS requires in the ESM module");
});

test("parseSemver parses X.Y.Z with optional prerelease and rejects junk", () => {
  assert.deepEqual(parseSemver("0.2.0"), { major: 0, minor: 2, patch: 0, prerelease: [] });
  assert.deepEqual(parseSemver("1.2.3-beta.1"), { major: 1, minor: 2, patch: 3, prerelease: ["beta", "1"] });
  assert.equal(parseSemver("0.2"), null);
  assert.equal(parseSemver("0.2.x"), null);
  assert.equal(parseSemver("1.2.3+meta")?.patch, 3, "build metadata ignored");
  assert.equal(parseSemver("release-0.2.0"), null);
  assert.equal(parseSemver(""), null);
});

test("compareSemver orders by semver precedence including prereleases", () => {
  assert.equal(compareSemver("0.2.0", "0.1.99"), 1);
  assert.equal(compareSemver("0.1.99", "0.2.0"), -1);
  assert.equal(compareSemver("0.2.0", "0.2.0"), 0);
  assert.equal(compareSemver("0.2.0", "0.2.0-rc.1"), 1, "release beats prerelease");
  assert.equal(compareSemver("0.2.0-rc.1", "0.1.99"), 1);
  assert.equal(compareSemver("0.2.0-beta.2", "0.2.0-beta.1"), 1);
  assert.equal(isNewerSemver("0.2.0", "0.1.54"), true);
  assert.equal(isNewerSemver("0.1.54", "0.2.0"), false);
  assert.equal(isNewerSemver("0.2.0", "0.2.0"), false);
  assert.equal(isNewerSemver("0.2.0-rc.1", "0.2.0"), false);
  assert.equal(isNewerSemver("0.2.0", "0.2.0-rc.1"), true);
  assert.equal(isNewerSemver("bad", "0.2.0"), false);
});

test("parseReleaseTag accepts release-X.Y.Z with optional v prefix and rejects other tags", () => {
  assert.equal(parseReleaseTag("release-0.2.0"), "0.2.0");
  assert.equal(parseReleaseTag("release-v0.2.0-rc.1"), "0.2.0-rc.1");
  assert.equal(parseReleaseTag("release-0.2.0+meta"), "0.2.0");
  assert.equal(parseReleaseTag("release-foo"), null);
  assert.equal(parseReleaseTag("v0.2.0"), null);
  assert.equal(parseReleaseTag("0.2.0"), null);
  assert.equal(parseReleaseTag(""), null);
});

test("pickUpdate selects the newest valid release-* tag and reports whether it is newer", () => {
  const releases = [
    { tag_name: "release-0.1.50", html_url: "https://github.com/x/y/releases/tag/release-0.1.50", body: "old", assets: [] },
    { tag_name: "junk-tag", html_url: "https://example.com/junk", body: "", assets: [] },
    { tag_name: "release-0.2.0", html_url: "https://github.com/x/y/releases/tag/release-0.2.0", body: "notes", published_at: "2026-12-20T00:00:00Z", assets: [{ name: "Baseless-0.2.0.AppImage", browser_download_url: "https://github.com/x/y/releases/download/release-0.2.0/Baseless-0.2.0.AppImage" }] },
    { tag_name: "release-0.1.60", html_url: "https://github.com/x/y/releases/tag/release-0.1.60", body: "", assets: [] },
  ];
  const r = pickUpdate({ current: "0.1.54", releases });
  assert.equal(r.latest, "0.2.0");
  assert.equal(r.newer, true);
  assert.equal(r.url, "https://github.com/x/y/releases/tag/release-0.2.0");
  assert.equal(r.notes, "notes");
  assert.equal(r.assets?.length, 1);
  assert.equal(pickUpdate({ current: "0.2.0", releases }).newer, false);
  assert.equal(pickUpdate({ current: "0.2.1", releases }).newer, false);
  assert.deepEqual(pickUpdate({ current: "0.1.54", releases: [] }), { latest: null, newer: false });
  assert.deepEqual(pickUpdate({ current: "0.1.54", releases: [{ tag_name: "release-nope" }] }), { latest: null, newer: false });
  assert.deepEqual(pickUpdate({ current: "0.1.54", releases: null as any }), { latest: null, newer: false });
});

test("platformAssetName names the platform artifact per OS and refuses unsupported architectures", () => {
  assert.equal(platformAssetName("linux", "0.2.0"), "Baseless-0.2.0.AppImage");
  assert.equal(platformAssetName("linux", "0.2.0", "x64"), "Baseless-0.2.0.AppImage");
  assert.equal(platformAssetName("darwin", "0.2.0"), null, "Intel macOS is not published");
  assert.equal(platformAssetName("darwin", "0.2.0", "arm64"), "Baseless-0.2.0.zip");
  assert.equal(platformAssetName("darwin", "0.2.0", "x64"), null, "no Intel macOS build is published");
  // GitHub Releases sanitises spaces in asset names to dots (electron-builder's
  // "Baseless Setup" artifactName becomes Baseless.Setup.<v>.exe on the release).
  assert.equal(platformAssetName("win32", "0.2.0"), "Baseless.Setup.0.2.0.exe");
  assert.equal(platformAssetName("win32", "0.2.0", "x64"), "Baseless.Setup.0.2.0.exe");
  assert.equal(platformAssetName("linux", "0.2.0", "arm64"), null, "no arm64 Linux build is published");
  assert.equal(platformAssetName("win32", "0.2.0", "arm64"), null, "no arm64 Windows build is published");
  assert.equal(platformAssetName("freebsd", "0.2.0"), null);
});

test("pickUpdate skips GitHub-marked prereleases and drafts for a stable current version", () => {
  const stable = { tag_name: "release-0.2.0", prerelease: false, html_url: "u2", assets: [] };
  const rc = { tag_name: "release-0.3.0-rc.1", prerelease: true, html_url: "u3", assets: [] };
  const draft = { tag_name: "release-0.4.0", draft: true, prerelease: false, html_url: "u4", assets: [] };
  const r = pickUpdate({ current: "0.2.0", releases: [stable, rc, draft] });
  assert.equal(r.latest, "0.2.0");
  assert.equal(r.newer, false, "a stable user is not offered 0.3.0-rc.1 or a draft");
  const rcUser = pickUpdate({ current: "0.3.0-rc.1", releases: [stable, rc] });
  assert.equal(rcUser.latest, "0.3.0-rc.1");
  // A stable release still wins over a lower-numbered rc even for rc users.
  const newerStable = { tag_name: "release-0.4.0", prerelease: false, html_url: "u4", assets: [] };
  assert.equal(pickUpdate({ current: "0.3.0-rc.1", releases: [newerStable, rc] }).latest, "0.4.0");
  // An rc with no stable flag still counts if GitHub doesn't mark it prerelease (tag says -rc).
  assert.equal(pickUpdate({ current: "0.2.0", releases: [{ tag_name: "release-0.3.0-rc.1", html_url: "u3", assets: [] }] }).latest, "0.3.0-rc.1");
});

test("isInsideDir only accepts paths under the given directory", () => {
  assert.equal(isInsideDir("/home/u/Downloads/baseless-update", "/home/u/Downloads/baseless-update/Baseless-0.2.0.AppImage"), true);
  assert.equal(isInsideDir("/home/u/Downloads/baseless-update", "/home/u/Downloads/baseless-update/../evil.sh"), false);
  assert.equal(isInsideDir("/home/u/Downloads/baseless-update", "/etc/passwd"), false);
  assert.equal(isInsideDir("/home/u/Downloads/baseless-update", "/home/u/Downloads/baseless-update-other/x"), false);
  assert.equal(isInsideDir("/home/u/Downloads/baseless-update", ""), false);
});

test("shortChecksum shows the first 12 hex chars and rejects non-hex", () => {
  assert.equal(shortChecksum("ABCDEF0123456789abcdef0123456789abcdef0123456789abcdef0123456789"), "abcdef012345");
  assert.equal(shortChecksum(null), "");
  assert.equal(shortChecksum("not-hex"), "");
  assert.equal(shortChecksum(""), "");
});

test("checksumForAsset parses sha256sum text and verifyChecksum compares hex case-insensitively", () => {
  const text = [
    "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  Baseless-0.2.0.AppImage",
    "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb *Baseless.Setup.0.2.0.exe",
    "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc  Baseless-0.2.0.dmg",
  ].join("\n");
  assert.equal(checksumForAsset(text, "Baseless-0.2.0.AppImage"), "a".repeat(64));
  assert.equal(checksumForAsset(text, "Baseless.Setup.0.2.0.exe"), "b".repeat(64));
  assert.equal(checksumForAsset(text, "Baseless-0.2.0.dmg"), "c".repeat(64));
  assert.equal(checksumForAsset(text, "missing.AppImage"), null);
  assert.equal(checksumForAsset("", "x"), null);
  assert.equal(verifyChecksum("A".repeat(64), "a".repeat(64)), true);
  assert.equal(verifyChecksum("a".repeat(64), "b".repeat(64)), false);
  assert.equal(verifyChecksum(null, "a".repeat(64)), false);
  assert.equal(verifyChecksum("a".repeat(64), null), false);
});

test("updatePercent clamps progress and returns null for unknown totals", () => {
  assert.equal(updatePercent(0, 100), 0);
  assert.equal(updatePercent(50, 100), 50);
  assert.equal(updatePercent(50.6, 100), 51);
  assert.equal(updatePercent(150, 100), 100);
  assert.equal(updatePercent(-3, 100), 0);
  assert.equal(updatePercent(5, 0), null);
  assert.equal(updatePercent(5, null), null);
  assert.equal(updatePercent(5, Number.NaN), null);
});

test("formatUpdateProgress shows percent and transferred size when known", () => {
  assert.equal(formatUpdateProgress(null), "Starting download…");
  assert.equal(formatUpdateProgress({ loaded: 0, total: 0, percent: null }), "Starting download…");
  const label = formatUpdateProgress({ loaded: 50 * 1024 * 1024, total: 100 * 1024 * 1024, percent: 50 });
  assert.match(label, /^50%/);
  assert.match(label, /50\.0 MB of 100\.0 MB/);
  const unknownTotal = formatUpdateProgress({ loaded: 2 * 1024 * 1024, total: 0, percent: null });
  assert.equal(unknownTotal, "2.0 MB downloaded");
});

test("update download reports progress over IPC and renders a progress bar", () => {
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
  const app = readRendererSource();
  const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const settingsUpdates = readFileSync(new URL("../electron/renderer/features/settings-updates.ts", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  assert.match(main, /updates:download-progress/);
  assert.match(preload, /onUpdateProgress/);
  assert.match(app + appShell, /api\.onUpdateProgress/);
  assert.match(settingsUpdates, /update-progress-fill/);
  assert.match(css, /\.update-progress-fill\b/);
  assert.match(css, /\.update-progress-fill\.indeterminate/);
  assert.match(guide, /progress bar/i);
});
