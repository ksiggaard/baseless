// Pure helpers for image blocks: standalone markdown line
//   ![alt](assets/…){width=NNN crop=l,t,r,b}
// Width is integer px (>= 40); crop values are 0..1 fractions of the source
// image, 3 decimals. Shared by the renderer and node tests.

const LINE_RE = /^!\[([^\]]*)\]\((assets\/[^)\s]+)\)(?:\{([^}]*)\})?$/;

export function parseImageLine(text) {
  if (typeof text !== "string") return null;
  const m = LINE_RE.exec(text.trim());
  if (!m) return null;
  const [, alt, path, attrs] = m;
  let width = null;
  let crop = null;
  let fill = null; // "container" → always 100% of the containing column/cell
  if (attrs) {
    for (const tok of attrs.trim().split(/\s+/)) {
      if (tok === "fill=container") fill = "container";
      const w = /^width=(\d+(?:\.\d+)?)$/.exec(tok);
      if (w) width = Number(w[1]);
      const c = /^crop=([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/.exec(tok);
      if (c) {
        const v = c.slice(1, 5).map(Number);
        if (v.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) crop = v;
      }
    }
  }
  return { alt, path, width: width === null ? null : Math.max(40, Math.round(width)), crop, fill };
}

const fmt3 = (n) => (Math.round(n * 1000) / 1000).toFixed(3);

/**
 * CSS geometry for a cropped viewport over a source image.
 * Given crop fractions [l,t,r,b], returns:
 *   aspectRatio: natural (or 1:1 fallback) aspect of the visible region
 *   imgWidthPct: img width as % of the viewport width
 *   translateXPct / translateYPct: transform offsets as % of the img's own box
 * so that source fraction (l,t) lands at the viewport's top-left.
 * Check: img width online = viewW * imgWidthPct/100 = viewW / cw;
 * shift in px = translateXPct/100 * imgWidth = -l * viewW — correct.
 */
export function cropGeometry(crop, naturalWidth = 0, naturalHeight = 0) {
  const [l, t, r, b] = crop;
  const cw = 1 - l - r, ch = 1 - t - b;
  const round = (n) => Math.round(n * 1e6) / 1e6;
  const aspectRatio = naturalWidth && naturalHeight
    ? `${round(naturalWidth * cw)} / ${round(naturalHeight * ch)}`
    : `${round(cw)} / ${round(ch)}`;
  return {
    aspectRatio,
    imgWidthPct: 100 / cw,
    translateXPct: -l * 100,
    translateYPct: -t * 100,
  };
}

export function formatImageLine({ alt = "", path, width = null, crop = null, fill = null }) {
  const attrs = [];
  if (fill === "container") {
    // Fill mode: no fixed width; the image tracks its container's width.
    attrs.push("fill=container");
  } else if (width !== null && width !== undefined) {
    attrs.push(`width=${Math.max(40, Math.round(Number(width)))}`);
  }
  if (crop) attrs.push(`crop=${crop.map(fmt3).join(",")}`);
  const suffix = attrs.length ? `{${attrs.join(" ")}}` : "";
  return `![${alt}](${path})${suffix}`;
}
