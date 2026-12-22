// Pure helpers for the in-app update check: semver comparison, release-tag
// parsing, update decision and release checksum lookup. No Electron, no
// network, no DOM — so node:test can exercise them directly.
//
// The GitHub fetch lives alongside them (`checkGithubRelease`) but takes an
// injectable `fetchImpl` so tests stay offline. This module is imported by the
// sandboxed renderer (shortChecksum), so it must stay free of `node:` imports
// — Node-only path helpers live in node-paths.js instead.

/** Parse `X.Y.Z[-prerelease][+build]`; returns null when not semver. */
export function parseSemver(input) {
  const s = String(input ?? "").trim().replace(/^v/, "");
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(s);
  if (!m) return null;
  const prerelease = m[4] ? m[4].split(".") : [];
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), prerelease };
}

function comparePrerelease(a, b) {
  if (a.length === 0 && b.length === 0) return 0;
  if (a.length === 0) return 1; // release > prerelease
  if (b.length === 0) return -1;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i], y = b[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xNum = /^\d+$/.test(x), yNum = /^\d+$/.test(y);
    if (xNum && yNum) return Number(x) > Number(y) ? 1 : -1;
    if (xNum !== yNum) return xNum ? -1 : 1; // numeric < alphanumeric
    return x > y ? 1 : -1;
  }
  return 0;
}

/** Compare two semver strings: a > b => 1, a < b => -1, equal (or invalid) => 0. */
export function compareSemver(a, b) {
  const pa = parseSemver(a), pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  return comparePrerelease(pa.prerelease, pb.prerelease);
}

/** True when `candidate` is strictly newer than `current` (both semver). */
export function isNewerSemver(candidate, current) {
  const a = parseSemver(candidate), b = parseSemver(current);
  if (!a || !b) return false;
  return compareSemver(candidate, current) > 0;
}

/** `release-X.Y.Z[-pre]` (optional `v` after `release-`) => `X.Y.Z[-pre]`; else null. */
export function parseReleaseTag(tag) {
  const m = /^release-(v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/.exec(String(tag ?? ""));
  if (!m) return null;
  const version = m[1].replace(/^v/, "").replace(/\+.*$/, "");
  return parseSemver(version) ? version : null;
}

/**
 * Pick the newest valid release from a GitHub releases payload.
 * `releases` is the releases array (any order). Drafts are skipped; releases
 * GitHub marks `prerelease` are skipped for a stable `current` version (an
 * rc user may still be offered newer rcs). Returns
 * `{ latest, newer, url, assets, notes, publishedAt }` or `{ latest: null, newer: false }`.
 */
export function pickUpdate({ current, releases } = {}) {
  const list = Array.isArray(releases) ? releases : [];
  const currentSemver = parseSemver(current);
  const currentIsPrerelease = !!currentSemver && currentSemver.prerelease.length > 0;
  let best = null;
  for (const rel of list) {
    if (!rel || typeof rel !== "object") continue;
    if (rel.draft === true) continue;
    if (rel.prerelease === true && !currentIsPrerelease) continue;
    const version = parseReleaseTag(rel.tag_name);
    if (!version) continue;
    if (!best || compareSemver(version, best.version) > 0) best = { version, rel };
  }
  if (!best) return { latest: null, newer: false };
  return {
    latest: best.version,
    newer: isNewerSemver(best.version, current),
    url: typeof best.rel.html_url === "string" ? best.rel.html_url : null,
    assets: Array.isArray(best.rel.assets) ? best.rel.assets : [],
    notes: typeof best.rel.body === "string" ? best.rel.body : "",
    publishedAt: best.rel.published_at || null,
  };
}

/** Expected release asset filename for a platform/arch and version. Only
 *  x64 Linux/Windows and x64/arm64 macOS builds are published; other
 *  architectures return null so the UI offers the release page instead. */
export function platformAssetName(platform, version, arch = "x64") {
  if (!version) return null;
  if (platform === "linux") return arch === "x64" ? `Baseless-${version}.AppImage` : null;
  if (platform === "darwin") return arch === "x64" || arch === "arm64" ? `Baseless-${version}.zip` : null;
  if (platform === "win32") return arch === "x64" ? `Baseless.Setup.${version}.exe` : null;
  return null;
}

/** Look up the lowercase hex SHA-256 for `assetName` in `sha256sum` text. */
export function checksumForAsset(text, assetName) {
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line.trim());
    if (m && m[2] === assetName) return m[1].toLowerCase();
  }
  return null;
}

/** Case-insensitive hex compare; false when either side is missing. */
export function verifyChecksum(actualHex, expectedHex) {
  if (!actualHex || !expectedHex) return false;
  return String(actualHex).toLowerCase() === String(expectedHex).toLowerCase();
}

/** First 12 hex chars for compact display. */
export function shortChecksum(hex) {
  const s = String(hex ?? "").toLowerCase();
  return /^[0-9a-f]+$/.test(s) ? s.slice(0, 12) : "";
}

/** Download progress percentage (0-100), or null when the total is unknown. */
export function updatePercent(loaded, total) {
  const l = Number(loaded);
  const t = Number(total);
  if (!Number.isFinite(l) || !Number.isFinite(t) || t <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((l / t) * 100)));
}

function formatUpdateSize(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Human progress label for the update download card/banner. */
export function formatUpdateProgress(progress) {
  if (!progress || typeof progress !== "object") return "Starting download…";
  const loaded = Math.max(0, Number(progress.loaded) || 0);
  const total = Math.max(0, Number(progress.total) || 0);
  const pctRaw = progress.percent != null ? Number(progress.percent) : updatePercent(loaded, total);
  const pct = Number.isFinite(pctRaw) ? Math.max(0, Math.min(100, Math.round(pctRaw))) : null;
  if (total > 0 && pct != null) {
    return `${pct}% · ${formatUpdateSize(loaded)} of ${formatUpdateSize(total)}`;
  }
  if (loaded > 0) return `${formatUpdateSize(loaded)} downloaded`;
  return "Starting download…";
}

const DEFAULT_REPO = "ksiggaard/baseless";
const DEFAULT_API = "https://api.github.com";

/**
 * Ask GitHub for the repo's releases and decide whether an update exists.
 * Never throws: network/HTTP/JSON failures resolve to `{ ok: false, ... }`.
 * The list endpoint returns the latest 20 releases; `pickUpdate` picks the
 * highest eligible semver tag regardless of order.
 */
export async function checkGithubRelease({
  fetchImpl = globalThis.fetch,
  repo = DEFAULT_REPO,
  current,
  timeoutMs = 5000,
  apiBase = DEFAULT_API,
} = {}) {
  const url = `${apiBase}/repos/${repo}/releases?per_page=20`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": `Baseless/${current || "0.0.0"} (update check)`,
      },
      signal: ctrl.signal,
    });
    if (!res || !res.ok) return { ok: false, error: `HTTP ${res ? res.status : "?"}` };
    const releases = await res.json();
    if (!Array.isArray(releases)) return { ok: false, error: "unexpected response" };
    const info = pickUpdate({ current, releases });
    return { ok: true, current, ...info };
  } catch (e) {
    return { ok: false, error: e && e.name === "AbortError" ? "timeout" : String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}
