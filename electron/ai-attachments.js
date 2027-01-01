// Image attachments for the AI assistant: normalization, data-URL helpers and
// extracting workspace image paths from page blocks (for "attach page images").
// Pure (no DOM, no Electron) so node:test covers parsing and limits.
import { parseImageLine } from "./renderer/image-block.js";

export const MAX_AI_ATTACHMENTS = 6;
export const MAX_AI_ATTACHMENT_BYTES = 8 * 1024 * 1024;

/** Parse a `data:<mime>;base64,<data>` URL. Returns `{ mime, data }` or null. */
export function parseDataUrl(url) {
  const m = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(String(url ?? "").trim());
  if (!m) return null;
  const mime = m[1].toLowerCase();
  const data = m[2].replace(/\s+/g, "");
  if (!data) return null;
  return { mime, data };
}

function base64Bytes(data) {
  const s = String(data || "");
  if (!s) return 0;
  const pad = s.endsWith("==") ? 2 : s.endsWith("=") ? 1 : 0;
  return Math.floor((s.length * 3) / 4) - pad;
}

/** Validate and normalize one attachment (`{ name, mime, data }` base64). */
export function normalizeAttachment(raw) {
  if (!raw || typeof raw !== "object") return null;
  let mime = typeof raw.mime === "string" ? raw.mime.toLowerCase().trim() : "";
  let data = typeof raw.data === "string" ? raw.data.trim() : "";
  // Accept a data URL in `dataUrl`/`url` too.
  const fromUrl = parseDataUrl(raw.dataUrl || raw.url || "");
  if (fromUrl && !data) { mime = fromUrl.mime; data = fromUrl.data; }
  if (!data) return null;
  if (!/^image\/[a-z0-9.+-]+$/.test(mime)) return null;
  // SVG is not accepted by vision providers; skip it.
  if (mime === "image/svg+xml") return null;
  const bytes = base64Bytes(data);
  if (bytes <= 0 || bytes > MAX_AI_ATTACHMENT_BYTES) return null;
  const name = String(raw.name || "").trim().slice(0, 120) || `image.${mime.split("/")[1] || "png"}`;
  return { name, mime, data };
}

/** Normalize a list of attachments (drops invalid ones, enforces the count limit). */
export function normalizeAttachments(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const a = normalizeAttachment(raw);
    if (a) out.push(a);
    if (out.length >= MAX_AI_ATTACHMENTS) break;
  }
  return out;
}

/** Build an attachment from a data URL (paste / file read / fetch). */
export function attachmentFromDataUrl(dataUrl, name = "") {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return null;
  return normalizeAttachment({ name, mime: parsed.mime, data: parsed.data });
}

/** Build an attachment from raw base64 + mime (e.g. `api.pickImage`). */
export function attachmentFromBase64(base64, mime, name = "") {
  return normalizeAttachment({ name, mime, data: base64 });
}

/** Data URL for rendering an attachment thumbnail in the chat. */
export function attachmentDataUrl(att) {
  if (!att || !att.mime || !att.data) return "";
  return `data:${att.mime};base64,${att.data}`;
}

/** Workspace image paths referenced by page blocks (image block lines). */
export function imagePathsFromBlocks(blocks) {
  const out = [];
  for (const b of Array.isArray(blocks) ? blocks : []) {
    if (!b || b.type !== "image") continue;
    const info = parseImageLine(String(b.text || ""));
    if (info && info.path && !out.some((x) => x.path === info.path)) out.push({ path: info.path, alt: info.alt || "" });
  }
  return out;
}

/** MIME type guessed from a file name (for `api.pickImage` results). */
export function mimeFromName(name) {
  const ext = String(name || "").toLowerCase().split(".").pop();
  return ({
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
    bmp: "image/bmp", avif: "image/avif", svg: "image/svg+xml",
  })[ext] || "";
}
