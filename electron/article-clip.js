// Pure helpers for the "Pull article from URL" power-menu action.
// Keeps URL validation, extraction-clarity checks and Markdown assembly
// testable without a DOM or network.

/** Normalize a user-entered article URL; adds https:// when the scheme is omitted. */
export function normalizeArticleUrl(raw) {
  let s = String(raw ?? "").trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** True when the fetched page does not look clearly like a single article and
 *  the user should be asked what to pull. */
export function articleNeedsClarification(page) {
  if (!page || typeof page !== "object") return true;
  const content = String(page.content ?? "").trim();
  if (!content) return true;
  const words = (content.match(/[A-Za-z0-9\u00C0-\u024F]+/g) || []).length;
  if (content.length < 180 || words < 35) return true;
  const title = String(page.title ?? "").trim();
  if (!title && content.length < 600) return true;
  const lower = content.toLowerCase();
  if (content.length < 2000 && /(enable javascript|access denied|captcha|subscribe to continue|verify you are human)/.test(lower)) return true;
  return false;
}

/** Page title for a pulled article, falling back to the site hostname. */
export function articleTitle(page) {
  const title = String(page && page.title ? page.title : "").trim();
  if (title) return title;
  try {
    const u = new URL(String(page && page.url ? page.url : ""));
    return u.hostname.replace(/^www\./i, "") || "Web article";
  } catch {
    return "Web article";
  }
}

/** Build the Markdown body for a pulled article: readable text, remote image
 *  lines (later materialized locally) and a source link. */
export function articleMarkdown(page, { includeImages = true, maxImages = 20 } = {}) {
  const content = String(page && page.content ? page.content : "").trim();
  const parts = [];
  if (content) parts.push(content);
  if (includeImages) {
    const images = Array.isArray(page && page.images) ? page.images : [];
    const lines = [];
    const seen = new Set();
    for (const img of images) {
      const url = String(img && img.url ? img.url : "").trim();
      if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
      seen.add(url);
      const alt = String(img.alt || "image").replace(/[\[\]\r\n]+/g, " ").replace(/\s+/g, " ").trim() || "image";
      lines.push(`![${alt}](${url})`);
      if (lines.length >= maxImages) break;
    }
    if (lines.length) parts.push(lines.join("\n\n"));
  }
  const source = String(page && page.url ? page.url : "").trim();
  if (source) parts.push(`[Source](${source})`);
  return `${parts.join("\n\n").trim()}\n`;
}
