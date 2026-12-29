// Pure helpers for small captions under media and diagram blocks. Captions
// live on the block object (`block.caption`) and persist in page markdown as
// an adjacent HTML comment line:
//   <!-- baseless-caption: A short caption -->
// so they move and round-trip with their block while staying invisible in
// ordinary Markdown renderers.

export const CAPTION_MARKER_PREFIX = "<!-- baseless-caption: ";
export const CAPTION_MARKER_SUFFIX = " -->";

/** Single-line trimmed caption text from arbitrary input. */
export function normalizeCaption(text) {
  return String(text ?? "").replace(/[\r\n]/g, " ").trim();
}

/** True when this block type can render a caption underneath. */
export function isCaptionableBlock(block) {
  const type = String(block && block.type || "");
  if (type === "image" || type === "video" || type === "drawing") return true;
  if (type === "code") {
    const lang = String(block && block.lang || "").trim().toLowerCase();
    return lang === "chart" || lang === "mermaid";
  }
  return false;
}

/** Encode caption text as the markdown metadata comment line (or "" when empty). */
export function encodeCaptionMarker(text) {
  const clean = normalizeCaption(text);
  if (!clean) return "";
  const escaped = clean.replace(/&/g, "&amp;").replace(/-->/g, "--&gt;");
  return `${CAPTION_MARKER_PREFIX}${escaped}${CAPTION_MARKER_SUFFIX}`;
}

/** Decode a markdown metadata comment line into caption text, or null. */
export function parseCaptionMarker(line) {
  const t = String(line ?? "").trim();
  if (!t.startsWith(CAPTION_MARKER_PREFIX) || !t.endsWith(CAPTION_MARKER_SUFFIX)) return null;
  const inner = t.slice(CAPTION_MARKER_PREFIX.length, t.length - CAPTION_MARKER_SUFFIX.length);
  const decoded = inner.replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const clean = normalizeCaption(decoded);
  return clean || null;
}

/** Append the caption metadata line to rendered markdown for one block. */
export function captionMarkdownForBlock(block) {
  if (!isCaptionableBlock(block)) return "";
  return encodeCaptionMarker(block && block.caption);
}
