// Pure helpers for turning standalone remote markdown image lines in an AI
// page update into local workspace image blocks (downloaded by the renderer).

const REMOTE_IMAGE_LINE = /^(\s*)!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)\s*$/i;

/** Find standalone remote image lines (`![alt](https://...)`), capped for safety. */
export function extractRemoteImageLines(markdown, { max = 12 } = {}) {
  const lines = String(markdown ?? "").split("\n");
  const limit = Math.max(1, Math.min(50, Number.isFinite(Number(max)) ? Math.trunc(Number(max)) : 12));
  const out = [];
  for (let line = 0; line < lines.length && out.length < limit; line++) {
    const m = REMOTE_IMAGE_LINE.exec(lines[line]);
    if (!m) continue;
    out.push({ line, alt: m[2] || "image", url: m[3] });
  }
  return out;
}

/** Replace specific remote image lines with local markdown (by 0-based line). */
export function replaceRemoteImageLines(markdown, replacements = []) {
  const byLine = new Map();
  for (const r of Array.isArray(replacements) ? replacements : []) {
    if (!r || !Number.isInteger(r.line) || typeof r.markdown !== "string") continue;
    byLine.set(r.line, r.markdown);
  }
  if (!byLine.size) return String(markdown ?? "");
  return String(markdown ?? "").split("\n").map((line, i) => (byLine.has(i) ? byLine.get(i) : line)).join("\n");
}
