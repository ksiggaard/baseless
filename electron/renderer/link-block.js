// Pure helpers for link blocks: a standalone markdown line
//   [link:<style>] <url> <json-meta>
// style: "card" | "url" | "title" | "embed"; meta: { title, description, site, image, videoId? }.
// "embed" is an inline player (e.g. YouTube).

const URL_RE = /^https?:\/\/\S+$/i;

/** Extract a YouTube video id from common youtube URLs (watch?v=, youtu.be/, shorts/, embed/). */
export function youtubeId(url) {
  let u;
  try { u = new URL(String(url || "")); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, "").toLowerCase();
  if (host === "youtu.be") return /^([A-Za-z0-9_-]{6,})/.exec(u.pathname.slice(1))?.[1] || null;
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") return /^[A-Za-z0-9_-]{6,}$/.test(u.searchParams.get("v") || "") ? u.searchParams.get("v") : null;
    const m = /^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{6,})/.exec(u.pathname);
    return m ? m[1] : null;
  }
  return null;
}

/** Trimmed text that is a single http(s) URL → the URL, else null. */
export function isSingleUrl(text) {
  const t = String(text ?? "").trim();
  if (!t || /\s/.test(t)) return null;
  return URL_RE.test(t) ? t : null;
}

const EMPTY_META = () => ({ title: "", description: "", site: "", image: "", videoId: "", fill: "" });

export function parseLinkLine(text) {
  const line = String(text ?? "").trim();
  const m = /^\[link:(card|url|title|embed)\]\s+(\S+)\s+(\{[\s\S]*\})$/.exec(line);
  if (!m) return null;
  const [, style, url, jsonText] = m;
  if (!URL_RE.test(url)) return null;
  let meta;
  try {
    const raw = JSON.parse(jsonText);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    meta = EMPTY_META();
    for (const k of Object.keys(meta)) {
      if (typeof raw[k] === "string") meta[k] = raw[k];
    }
  } catch {
    return null;
  }
  return { style, url, meta };
}

/** Compact single-line metadata JSON (newlines encoded, so the line stays one line). */
function metaJson(meta) {
  const m = EMPTY_META();
  for (const k of Object.keys(m)) if (meta && typeof meta[k] === "string") m[k] = meta[k];
  return JSON.stringify(m).replace(/[\r\n]+/g, "\\n");
}

export function formatLinkLine({ style, url, meta }) {
  const st = style === "url" || style === "title" || style === "embed" ? style : "card";
  return `[link:${st}] ${url} ${metaJson(meta)}`;
}
