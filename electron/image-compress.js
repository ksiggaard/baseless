// Shared image compression helpers. Pure sizing/naming/quality helpers are
// renderer- and Node-test-safe; `compressImageBase64` uses browser canvas APIs
// in the renderer to resize oversized images and encode them as WebP.
//
// Policy: new raster images are scaled down so the longest side is at most
// 4K (3840 px), then encoded as WebP at the user's chosen quality (default
// 80%). SVG vectors and GIFs (often animated) are kept as-is; any decode or
// encode failure falls back to the original bytes so uploads never break.

export const MAX_IMAGE_EDGE = 3840;
export const MIN_IMAGE_QUALITY = 40;
export const MAX_IMAGE_QUALITY = 100;
export const DEFAULT_IMAGE_QUALITY = 80;

/** Clamp a user quality value to 40-100; invalid/blank values use the default. */
export function normalizeImageQuality(raw) {
  if (raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "")) {
    return DEFAULT_IMAGE_QUALITY;
  }
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_IMAGE_QUALITY;
  return Math.max(MIN_IMAGE_QUALITY, Math.min(MAX_IMAGE_QUALITY, Math.round(n)));
}

/** Scale within maxEdge on the longest side without ever upscaling. */
export function fitImageSize(width, height, maxEdge = MAX_IMAGE_EDGE) {
  const w = Number(width);
  const h = Number(height);
  const max = Number(maxEdge);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  if (!Number.isFinite(max) || max <= 0) return { width: Math.round(w), height: Math.round(h) };
  const scale = Math.min(1, max / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/** Safe base name with a .webp extension. */
export function replaceWithWebpName(name) {
  const base = String(name || "").split(/[\\/]/).pop() || "image";
  const stem = base.replace(/\.[^./\\]+$/, "").trim() || "image";
  return `${stem}.webp`;
}

/** Infer a MIME type from a filename extension (for clipboard/picker inputs). */
export function imageMimeForName(name) {
  const ext = (String(name || "").split(/[\\/]/).pop() || "").toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "";
  return ({
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
    gif: "image/gif", svg: "image/svg+xml", bmp: "image/bmp", avif: "image/avif",
  })[ext] || "";
}

/** SVG vectors and GIFs (often animated) are kept unchanged. */
export function shouldKeepOriginalImage({ name = "", mime = "" } = {}) {
  const m = String(mime || imageMimeForName(name)).toLowerCase();
  if (m === "image/svg+xml" || m === "image/gif") return true;
  const ext = (String(name || "").split(/[\\/]/).pop() || "").toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "";
  return ext === "svg" || ext === "gif";
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("could not decode image"));
    img.src = src;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    try { canvas.toBlob((blob) => resolve(blob), type, quality); }
    catch { resolve(null); }
  });
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result || "");
      const i = s.indexOf(",");
      resolve(i >= 0 ? s.slice(i + 1) : s);
    };
    fr.onerror = () => reject(fr.error || new Error("could not read image"));
    fr.readAsDataURL(blob);
  });
}

/**
 * Compress/resize one base64 image for workspace storage.
 * Returns `{ base64, name, mime, width?, height?, compressed, skipped? }`.
 * Falls back to the original bytes if decoding/encoding fails.
 */
export async function compressImageBase64({ name = "image", base64, mime = "", quality = DEFAULT_IMAGE_QUALITY, maxEdge = MAX_IMAGE_EDGE } = {}) {
  const original = { base64: String(base64 ?? ""), name: name || "image", mime: mime || imageMimeForName(name), compressed: false };
  if (!original.base64) return { ...original, skipped: true };
  if (shouldKeepOriginalImage({ name: original.name, mime: original.mime })) {
    return { ...original, skipped: true };
  }
  if (typeof document === "undefined" || typeof Image === "undefined") return { ...original, skipped: true };
  try {
    const q = normalizeImageQuality(quality);
    const type = original.mime || "image/*";
    const src = original.base64.startsWith("data:") ? original.base64 : `data:${type};base64,${original.base64}`;
    const img = await loadImageElement(src);
    const srcW = Number(img.naturalWidth || img.width || 0);
    const srcH = Number(img.naturalHeight || img.height || 0);
    const fit = fitImageSize(srcW, srcH, maxEdge);
    if (!fit) return { ...original, skipped: true };
    const canvas = document.createElement("canvas");
    canvas.width = fit.width;
    canvas.height = fit.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { ...original, skipped: true };
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, fit.width, fit.height);
    const blob = await canvasToBlob(canvas, "image/webp", q / 100);
    if (!blob || blob.size === 0 || !/^image\/webp$/i.test(blob.type || "")) {
      return { ...original, skipped: true };
    }
    const outBase64 = await blobToBase64(blob);
    return {
      base64: outBase64,
      name: replaceWithWebpName(original.name),
      mime: "image/webp",
      width: fit.width,
      height: fit.height,
      compressed: true,
      resized: fit.width !== srcW || fit.height !== srcH,
    };
  } catch {
    return { ...original, skipped: true };
  }
}
