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

const EMPTY_META = () => ({ title: "", description: "", site: "", image: "", videoId: "", fill: "", start: "", end: "" });

/** Parse a YouTube clip time (seconds, m:ss, h:mm:ss or 1m30s) to whole seconds. */
export function parseYouTubeTime(value) {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Number(raw);
  let m = /^(?:(\d+):)?(\d+):(\d{2})$/.exec(raw);
  if (m) {
    const h = m[1] ? Number(m[1]) : 0;
    const min = Number(m[2]);
    const sec = Number(m[3]);
    if (sec >= 60) return null;
    if (m[1] && min >= 60) return null;
    return h * 3600 + min * 60 + sec;
  }
  if (/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.test(raw) && /[hms]/.test(raw)) {
    m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw);
    return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
  }
  return null;
}

export function formatYouTubeTime(value) {
  const sec = parseYouTubeTime(value);
  if (sec == null) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** Read optional start/end clip times from a YouTube URL's t/start/end params. */
export function youtubeRangeFromUrl(url) {
  let u;
  try { u = new URL(String(url || "")); } catch { return { start: null, end: null }; }
  const start = parseYouTubeTime(u.searchParams.get("start") ?? u.searchParams.get("t"));
  const end = parseYouTubeTime(u.searchParams.get("end"));
  return { start, end };
}

/** Build a YouTube embed source using the local origin wrapper when available,
 *  applying optional start/end seconds from explicit values, link meta or URL. */
export function youtubeEmbedSrc(origin, videoId, opts = {}) {
  const vid = String(videoId || "").trim();
  if (!vid) return "";
  const meta = opts && typeof opts.meta === "object" && opts.meta ? opts.meta : {};
  const urlRange = youtubeRangeFromUrl(opts && opts.url || "");
  const start = parseYouTubeTime(opts.start) ?? parseYouTubeTime(meta.start) ?? urlRange.start;
  const end = parseYouTubeTime(opts.end) ?? parseYouTubeTime(meta.end) ?? urlRange.end;
  const params = new URLSearchParams({ rel: "0" });
  if (start != null) params.set("start", String(start));
  if (end != null && (start == null || end > start)) params.set("end", String(end));
  const base = origin ? `${String(origin).replace(/\/$/, "")}/youtube/${encodeURIComponent(vid)}` : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}`;
  return `${base}?${params.toString()}`;
}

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
