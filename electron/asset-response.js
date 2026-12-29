// Range parsing and caching policy for the baseless-asset protocol handler.
// Kept pure so node:test can cover media seeking and immutable asset caching.

/** Parse a single `Range: bytes=...` header against a file size.
 *  Returns { start, end } for a satisfiable range, { invalid: true } for an
 *  unsatisfiable range (416), or null to ignore the header and send the file. */
export function parseRangeHeader(value, size) {
  const total = Number(size);
  if (!value || !Number.isFinite(total) || total <= 0) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(value).trim());
  if (!m) return null;
  const [, rawStart, rawEnd] = m;
  if (!rawStart && !rawEnd) return null;
  let start;
  let end;
  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null;
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(rawStart);
    if (!Number.isSafeInteger(start) || start < 0) return null;
    end = rawEnd === "" ? total - 1 : Math.min(Number(rawEnd), total - 1);
    if (!Number.isSafeInteger(end) || end < start) return { invalid: true };
  }
  if (start >= total) return { invalid: true };
  return { start, end };
}

/** Content-addressed workspace files (assets/ and attachments/) are immutable
 *  for a given path, so Chromium may cache them instead of re-fetching on every
 *  render; everything else stays no-cache. */
export function assetCacheControl(rel) {
  const path = String(rel || "").replace(/\\/g, "/").replace(/^\.\//, "");
  return /^(assets|attachments)\//.test(path)
    ? "public, max-age=31536000, immutable"
    : "no-cache";
}
