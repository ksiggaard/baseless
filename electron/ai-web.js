// Web research helpers for the AI assistant: keyless RSS search, HTML-to-text
// extraction and SSRF-safe fetching. Pure/injectable so node:test can exercise
// parsing, bounds and private-network blocking without real network requests.
import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

const SEARCH_ENDPOINT = "https://www.bing.com/search";
const USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 Baseless/0.2";
const MAX_REDIRECTS = 4;
const MAX_SEARCH_LIMIT = 10;
const MAX_FETCH_BYTES = 1_500_000;
const MAX_CONTENT_CHARS = 50000;
const DEFAULT_FETCH_CHARS = 20000;
const DEFAULT_TIMEOUT_MS = 15000;
const MAX_PAGE_IMAGES = 20;
const MAX_PAGE_LINKS = 40;
const MAX_IMAGE_BYTES = 8_000_000;

const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  ndash: "–", mdash: "—", hellip: "…", middot: "·", bull: "•",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»",
  copy: "©", reg: "®", trade: "™", deg: "°", plusmn: "±", times: "×", divide: "÷",
  eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", ccedil: "ç", uuml: "ü", ouml: "ö", auml: "ä", oslash: "ø", aring: "å", aelig: "æ",
};

export function decodeHtmlEntities(text) {
  return String(text ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, ent) => {
    const e = String(ent);
    if (e[0] === "#") {
      const hex = e[1] === "x" || e[1] === "X";
      const code = parseInt(e.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match;
      try { return String.fromCodePoint(code); } catch { return match; }
    }
    const val = NAMED_ENTITIES[e.toLowerCase()];
    return val != null ? val : match;
  });
}

function stripTags(text) {
  return decodeHtmlEntities(String(text ?? "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function xmlField(block, tag) {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = re.exec(block);
  if (!m) return "";
  const raw = m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/i, "$1");
  return raw.trim();
}

export function parseBingRss(xml) {
  const results = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(String(xml ?? "")))) {
    const block = m[1];
    const title = stripTags(xmlField(block, "title"));
    const url = decodeHtmlEntities(xmlField(block, "link")).trim();
    const snippet = stripTags(xmlField(block, "description"));
    if (!url) continue;
    results.push({ title: title || url, url, snippet });
  }
  return results;
}

function unwrapBingNewsUrl(raw) {
  try {
    const u = new URL(String(raw || ""));
    if (/(^|\.)bing\.com$/i.test(u.hostname) && /apiclick/i.test(u.pathname)) {
      const target = u.searchParams.get("url");
      if (target && /^https?:\/\//i.test(target)) return target;
    }
  } catch { /* keep original */ }
  return raw;
}

export function parseBingNewsRss(xml) {
  return parseBingRss(xml).map((r) => ({ ...r, url: unwrapBingNewsUrl(r.url) }));
}

const SEARCH_STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "what", "which", "how", "are", "was", "were",
  "of", "to", "in", "on", "at", "by", "a", "an", "is", "or", "best", "top",
]);

function queryTokens(query) {
  const raw = String(query || "").toLowerCase().match(/[a-z0-9]+/g) || [];
  return [...new Set(raw.filter((t) => t.length >= 2 && !SEARCH_STOPWORDS.has(t)))];
}

function resultScore(result, tokens) {
  const text = `${result.title || ""} ${result.snippet || ""}`.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    const stem = token.length > 3 && token.endsWith("s") ? token.slice(0, -1) : token;
    if (text.includes(token) || (stem.length >= 2 && text.includes(stem))) score++;
  }
  return score;
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function metaContent(html, name) {
  const escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']*)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${escaped}["']`, "i"),
  ];
  for (const re of patterns) {
    const m = re.exec(html);
    if (m) return decodeHtmlEntities(m[1]).replace(/\s+/g, " ").trim();
  }
  return "";
}

function titleFromHtml(html) {
  const og = metaContent(html, "og:title");
  if (og) return og;
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!m) return "";
  return decodeHtmlEntities(m[1].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

/** Remove chrome and convert HTML into readable text without external deps. */
export function extractReadableText(html, { maxChars = DEFAULT_FETCH_CHARS } = {}) {
  const source = String(html ?? "");
  const limit = clampInt(maxChars, 1, MAX_CONTENT_CHARS, DEFAULT_FETCH_CHARS);
  const title = titleFromHtml(source);
  const description = metaContent(source, "og:description") || metaContent(source, "description");
  let body = source
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|canvas|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(nav|header|footer|aside|form)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  body = body
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/(p|div|section|article|main|h[1-6]|li|tr|blockquote|pre|table|ul|ol|dd|dt)>/gi, "\n\n")
    .replace(/<\/(td|th)>/gi, " ")
    .replace(/<[^>]+>/g, "");
  body = decodeHtmlEntities(body)
    .replace(/[ \t\f\v\r]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const truncated = body.length > limit;
  return {
    title,
    description,
    content: truncated ? body.slice(0, limit).trimEnd() : body,
    truncated,
  };
}

function attrValue(attrs, names) {
  for (const name of names) {
    const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
    const m = re.exec(attrs);
    if (m) return decodeHtmlEntities(m[1] ?? m[2] ?? m[3] ?? "").trim();
  }
  return "";
}

function resolveHttpUrl(raw, baseUrl) {
  const value = decodeHtmlEntities(String(raw ?? "").trim());
  if (!value || value.startsWith("#") || /^(mailto:|tel:|javascript:|data:)/i.test(value)) return "";
  try {
    const u = new URL(value, baseUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    return u.toString();
  } catch { return ""; }
}

/** Extract absolute image and link candidates from a page for Web mode research. */
export function extractPageAssets(html, baseUrl) {
  const source = String(html ?? "");
  const images = [];
  const seenImages = new Set();
  const pushImage = (rawUrl, rawAlt = "") => {
    if (images.length >= MAX_PAGE_IMAGES) return;
    const url = resolveHttpUrl(rawUrl, baseUrl);
    if (!url || seenImages.has(url)) return;
    seenImages.add(url);
    images.push({ url, alt: stripTags(rawAlt) });
  };
  const ogImage = metaContent(source, "og:image") || metaContent(source, "twitter:image");
  if (ogImage) {
    const ogAlt = metaContent(source, "og:image:alt") || metaContent(source, "twitter:image:alt");
    pushImage(ogImage, ogAlt);
  }
  const content = source
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|canvas|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(nav|header|footer|aside|form)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  let m;
  const imgRe = /<img\b([^>]*)>/gi;
  while ((m = imgRe.exec(content)) && images.length < MAX_PAGE_IMAGES) {
    const attrs = m[1];
    const alt = attrValue(attrs, ["alt"]);
    const width = Number(attrValue(attrs, ["width"]));
    const height = Number(attrValue(attrs, ["height"]));
    if (Number.isFinite(width) && width > 0 && width < 100) continue;
    if (Number.isFinite(height) && height > 0 && height < 80) continue;
    // Prefer lazy-load data attributes over placeholder src values.
    let src = attrValue(attrs, ["data-src", "data-lazy-src", "data-original", "src"]);
    if (!src || /^data:/i.test(src)) {
      const srcset = attrValue(attrs, ["srcset", "data-srcset"]);
      if (srcset) src = srcset.split(",")[0].trim().split(/\s+/)[0] || "";
    }
    if (src && !/^data:/i.test(src) && !/gravatar\.com|\/favicon|\/avatar/i.test(src)) pushImage(src, alt);
  }
  const links = [];
  const seenLinks = new Set();
  const linkRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  while ((m = linkRe.exec(content)) && links.length < MAX_PAGE_LINKS) {
    const url = resolveHttpUrl(attrValue(m[1], ["href"]), baseUrl);
    if (!url || seenLinks.has(url)) continue;
    seenLinks.add(url);
    links.push({ url, text: stripTags(m[2]) || url });
  }
  return { images: images.slice(0, MAX_PAGE_IMAGES), links: links.slice(0, MAX_PAGE_LINKS) };
}

export function isPrivateAddress(address) {
  let addr = String(address || "").trim().toLowerCase();
  if (addr.startsWith("[") && addr.endsWith("]")) addr = addr.slice(1, -1);
  const zone = addr.indexOf("%");
  if (zone >= 0) addr = addr.slice(0, zone);
  if (!addr) return true;
  const family = isIP(addr);
  if (family === 4) {
    const parts = addr.split(".").map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }
  if (family === 6) {
    if (addr === "::" || addr === "::1") return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(addr);
    if (mapped) return isPrivateAddress(mapped[1]);
    // IPv4-mapped in hex form (e.g. ::ffff:7f00:1).
    const hexMapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(addr);
    if (hexMapped) {
      const hi = parseInt(hexMapped[1], 16);
      const lo = parseInt(hexMapped[2], 16);
      const ipv4 = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
      return isPrivateAddress(ipv4);
    }
    if (/^f[cd]/.test(addr)) return true; // fc00::/7 unique local
    if (/^fe[89ab]/.test(addr)) return true; // fe80::/10 link local
    if (/^ff/.test(addr)) return true; // multicast
    return false;
  }
  return true;
}

function isLocalHostname(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  return host === "localhost"
    || host.endsWith(".localhost")
    || host.endsWith(".local")
    || host.endsWith(".internal")
    || host.endsWith(".home.arpa")
    || host === "metadata.google.internal";
}

async function defaultLookup(host) {
  return dnsLookup(host, { all: true, verbatim: true });
}

export async function validatePublicUrl(rawUrl, { lookup = defaultLookup } = {}) {
  let u;
  try { u = new URL(String(rawUrl || "").trim()); }
  catch { throw new Error("Invalid URL."); }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  if (u.username || u.password) throw new Error("URLs with credentials are not allowed.");
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) throw new Error("Invalid URL.");
  if (isLocalHostname(host)) throw new Error("Local or private network URLs are not allowed.");
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error("Local or private network URLs are not allowed.");
    return u;
  }
  let addresses;
  try { addresses = await lookup(host, { all: true }); }
  catch { throw new Error(`Could not resolve hostname: ${host}`); }
  const list = (Array.isArray(addresses) ? addresses : [addresses])
    .map((entry) => (entry && typeof entry === "object" ? entry.address : entry))
    .filter(Boolean);
  if (!list.length) throw new Error(`Could not resolve hostname: ${host}`);
  if (list.some((address) => isPrivateAddress(address))) {
    throw new Error("Local or private network URLs are not allowed.");
  }
  return u;
}

function fetchSignal(timeoutMs) {
  try { return AbortSignal.timeout(timeoutMs); }
  catch {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), timeoutMs).unref?.();
    return ctrl.signal;
  }
}

export async function searchWeb(query, { limit = 6, fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const q = String(query ?? "").trim();
  if (!q) throw new Error("Search query is required.");
  const count = clampInt(limit, 1, MAX_SEARCH_LIMIT, 6);
  const tokens = queryTokens(q);
  const fetchRss = async (url) => {
    let res;
    try {
      res = await fetchImpl(url, {
        signal: fetchSignal(timeoutMs),
        headers: {
          "user-agent": USER_AGENT,
          accept: "application/rss+xml, application/xml, text/xml, */*",
          "accept-language": "en-US,en;q=0.8",
        },
      });
    } catch (e) {
      if (e && (e.name === "TimeoutError" || e.name === "AbortError")) throw new Error("Web search timed out.");
      throw new Error(`Web search failed: ${String((e && e.message) || e)}`);
    }
    if (!res || !res.ok) throw new Error(`Web search failed: HTTP ${res ? res.status : "error"}`);
    return res.text();
  };
  const webUrl = `${SEARCH_ENDPOINT}?format=rss&setlang=en-US&cc=US&count=${count}&q=${encodeURIComponent(q)}`;
  let webError = null;
  let webOk = false;
  let webResults = [];
  try {
    const xml = await fetchRss(webUrl);
    webResults = parseBingRss(xml);
    webOk = true;
  } catch (e) { webError = e; }
  const minScore = Math.min(2, tokens.length);
  const webRelevant = tokens.length
    ? webResults.filter((r) => resultScore(r, tokens) >= minScore)
    : webResults;
  if (webRelevant.length) {
    return { query: q, results: webRelevant.slice(0, count) };
  }
  // Bing's web RSS is flaky for some queries; fall back to its news RSS feed,
  // which returns directly usable article URLs (unwrapped from apiclick links).
  const newsUrl = `https://www.bing.com/news/search?format=rss&setlang=en-US&cc=US&q=${encodeURIComponent(q)}`;
  let newsError = null;
  let newsOk = false;
  let newsResults = [];
  try {
    const xml = await fetchRss(newsUrl);
    newsResults = parseBingNewsRss(xml);
    newsOk = true;
  } catch (e) { newsError = e; }
  if (newsResults.length) {
    const relevant = tokens.length
      ? newsResults.filter((r) => resultScore(r, tokens) >= minScore)
      : newsResults;
    const chosen = relevant.length ? relevant : newsResults;
    return { query: q, results: chosen.slice(0, count) };
  }
  if (webResults.length) return { query: q, results: webResults.slice(0, count) };
  if (webOk || newsOk) return { query: q, results: [] };
  throw newsError || webError || new Error("Web search failed.");
}

async function fetchWebPageDirect(rawUrl, {
  fetchImpl = globalThis.fetch,
  lookup = defaultLookup,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxChars = DEFAULT_FETCH_CHARS,
  maxBytes = MAX_FETCH_BYTES,
  userAgent = USER_AGENT,
} = {}) {
  const limit = clampInt(maxChars, 1, MAX_CONTENT_CHARS, DEFAULT_FETCH_CHARS);
  const byteLimit = clampInt(maxBytes, 1000, 10_000_000, MAX_FETCH_BYTES);
  let current = String(rawUrl ?? "").trim();
  const signal = fetchSignal(timeoutMs);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const u = await validatePublicUrl(current, { lookup });
    let res;
    try {
      res = await fetchImpl(u.toString(), {
        redirect: "manual",
        signal,
        headers: {
          "user-agent": userAgent,
          accept: "text/html, application/xhtml+xml, text/plain;q=0.9, application/json;q=0.7, */*;q=0.1",
          "accept-language": "en-US,en;q=0.8",
        },
      });
    } catch (e) {
      if (e && (e.name === "TimeoutError" || e.name === "AbortError")) throw new Error("Web fetch timed out.");
      throw new Error(`Web fetch failed: ${String((e && e.message) || e)}`);
    }
    const status = Number(res && res.status) || 0;
    if ([301, 302, 303, 307, 308].includes(status)) {
      const location = res.headers && res.headers.get ? res.headers.get("location") : "";
      if (!location) throw new Error(`HTTP ${status} redirect without location.`);
      if (hop === MAX_REDIRECTS) throw new Error("Too many redirects.");
      current = new URL(location, u).toString();
      continue;
    }
    if (!res || !res.ok) throw new Error(`HTTP ${status || "error"}${res && res.statusText ? ` ${res.statusText}` : ""}`);
    const rawType = (res.headers && res.headers.get ? res.headers.get("content-type") : "") || "";
    const contentType = String(rawType).split(";")[0].trim().toLowerCase();
    const isHtml = contentType === "text/html" || contentType === "application/xhtml+xml";
    const isText = contentType.startsWith("text/") && contentType !== "text/html";
    const isJson = contentType === "application/json";
    if (contentType && !isHtml && !isText && !isJson) {
      throw new Error(`Unsupported content type: ${contentType}. Only text and HTML pages can be read.`);
    }
    const declared = Number(res.headers && res.headers.get ? res.headers.get("content-length") : 0);
    if (Number.isFinite(declared) && declared > Math.max(byteLimit * 4, 10_000_000)) {
      throw new Error("Web page is too large.");
    }
    const bytes = typeof res.arrayBuffer === "function"
      ? new Uint8Array(await res.arrayBuffer())
      : new TextEncoder().encode(await res.text());
    const clippedBytes = bytes.length > byteLimit ? bytes.slice(0, byteLimit) : bytes;
    const text = new TextDecoder().decode(clippedBytes);
    const byteTruncated = bytes.length > byteLimit;
    if (isJson) {
      const content = text.slice(0, limit);
      return {
        url: u.toString(),
        title: "",
        description: "",
        content,
        truncated: byteTruncated || text.length > limit,
        contentType,
        images: [],
        links: [],
      };
    }
    if (isText) {
      const content = text.slice(0, limit);
      return {
        url: u.toString(),
        title: "",
        description: "",
        content,
        truncated: byteTruncated || text.length > limit,
        contentType,
        images: [],
        links: [],
      };
    }
    const extracted = extractReadableText(text, { maxChars: limit });
    const assets = extractPageAssets(text, u.toString());
    return {
      url: u.toString(),
      title: extracted.title,
      description: extracted.description,
      content: extracted.content,
      truncated: extracted.truncated || byteTruncated,
      contentType,
      images: assets.images,
      links: assets.links,
    };
  }
  throw new Error("Too many redirects.");
}

// Some sites answer ordinary automated fetches with 403 challenges but serve
// the same public page to link-preview clients. Retry once with a generic
// preview user agent; this is not host-specific.
const LINK_PREVIEW_USER_AGENT = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";

export async function fetchWebPage(rawUrl, opts = {}) {
  try {
    return await fetchWebPageDirect(rawUrl, opts);
  } catch (e) {
    if (/^HTTP 403\b/.test(String((e && e.message) || ""))) {
      try {
        return await fetchWebPageDirect(rawUrl, { ...opts, userAgent: LINK_PREVIEW_USER_AGENT });
      } catch { /* fall back to the original 403 below */ }
    }
    throw e;
  }
}

function imageNameFromResponse(u, contentType) {
  let base = "";
  try {
    base = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "");
  } catch { base = ""; }
  base = base.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "image";
  const ext = ({
    "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp",
    "image/gif": "gif", "image/svg+xml": "svg", "image/bmp": "bmp", "image/avif": "avif",
  })[contentType] || "img";
  if (!/\.[A-Za-z0-9]+$/.test(base)) base = `${base}.${ext}`;
  return base;
}

/** Securely download a public image URL for embedding via the Web tools. */
export async function fetchWebImage(rawUrl, {
  fetchImpl = globalThis.fetch,
  lookup = defaultLookup,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxBytes = MAX_IMAGE_BYTES,
} = {}) {
  const byteLimit = clampInt(maxBytes, 1, 20_000_000, MAX_IMAGE_BYTES);
  let current = String(rawUrl ?? "").trim();
  const signal = fetchSignal(timeoutMs);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const u = await validatePublicUrl(current, { lookup });
    let res;
    try {
      res = await fetchImpl(u.toString(), {
        redirect: "manual",
        signal,
        headers: {
          "user-agent": USER_AGENT,
          accept: "image/avif,image/webp,image/apng,image/png,image/jpeg,image/gif,image/svg+xml,image/*;q=0.8,*/*;q=0.1",
          "accept-language": "en-US,en;q=0.8",
        },
      });
    } catch (e) {
      if (e && (e.name === "TimeoutError" || e.name === "AbortError")) throw new Error("Image fetch timed out.");
      throw new Error(`Image fetch failed: ${String((e && e.message) || e)}`);
    }
    const status = Number(res && res.status) || 0;
    if ([301, 302, 303, 307, 308].includes(status)) {
      const location = res.headers && res.headers.get ? res.headers.get("location") : "";
      if (!location) throw new Error(`HTTP ${status} redirect without location.`);
      if (hop === MAX_REDIRECTS) throw new Error("Too many redirects.");
      current = new URL(location, u).toString();
      continue;
    }
    if (!res || !res.ok) throw new Error(`HTTP ${status || "error"}${res && res.statusText ? ` ${res.statusText}` : ""}`);
    const rawType = (res.headers && res.headers.get ? res.headers.get("content-type") : "") || "";
    const contentType = String(rawType).split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) {
      throw new Error(`Unsupported content type: ${contentType || "unknown"}. Only images can be saved.`);
    }
    const declared = Number(res.headers && res.headers.get ? res.headers.get("content-length") : 0);
    if (Number.isFinite(declared) && declared > byteLimit) throw new Error("Image is too large.");
    const bytes = typeof res.arrayBuffer === "function"
      ? new Uint8Array(await res.arrayBuffer())
      : new TextEncoder().encode(await res.text());
    if (bytes.length > byteLimit) throw new Error("Image is too large.");
    return {
      url: u.toString(),
      name: imageNameFromResponse(u, contentType),
      contentType,
      base64: Buffer.from(bytes).toString("base64"),
    };
  }
  throw new Error("Too many redirects.");
}
