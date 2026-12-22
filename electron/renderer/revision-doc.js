// Pure helpers for rendered read-only page revisions in Git revision mode.
import { parseMarkdownBlocks } from "./md-blocks.js";

/** Remove Git conflict marker lines from a historical file snapshot so the
 *  read-only document view stays readable. Marker lines become blank lines so
 *  both sides remain as separate blocks. */
export function stripConflictMarkers(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => (/^<{7}(?:\s|$)/.test(line) || /^={7,}\s*$/.test(line) || /^>{7}(?:\s|$)/.test(line) ? "" : line))
    .join("\n");
}

function unquoteYamlValue(raw) {
  const v = String(raw ?? "").trim();
  if (!v) return "";
  if (v.startsWith('"') && v.endsWith('"')) {
    try { return JSON.parse(v); } catch { return v.slice(1, -1); }
  }
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

/** Parse the simple leading `---` header of a page and return metadata + body. */
export function parseRevisionPage(text) {
  const src = String(text ?? "");
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(src);
  if (!m) return { meta: { title: "" }, body: src };
  const meta = { title: "" };
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]] = unquoteYamlValue(kv[2]);
  }
  return { meta, body: src.slice(m[0].length) };
}

function blockSignature(block) {
  return JSON.stringify([
    block && block.type,
    block && block.text,
    block && block.checked == null ? null : !!block.checked,
    block && block.depth ? block.depth : 0,
    block && block.lang ? block.lang : "",
  ]);
}

/** Mark blocks that are new or changed relative to the previous revision. */
export function markChangedBlocks(blocks, previousBlocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  if (!Array.isArray(previousBlocks)) return list.map((b) => ({ ...b, changed: false }));
  const counts = new Map();
  for (const p of previousBlocks) {
    const sig = blockSignature(p);
    counts.set(sig, (counts.get(sig) || 0) + 1);
  }
  return list.map((b) => {
    const sig = blockSignature(b);
    const n = counts.get(sig) || 0;
    if (n > 0) {
      counts.set(sig, n - 1);
      return { ...b, changed: false };
    }
    return { ...b, changed: true };
  });
}

/** Full model for the read-only Document revision view. */
export function revisionDocumentModel(content, previousContent = null) {
  const clean = stripConflictMarkers(content);
  const { meta, body } = parseRevisionPage(clean);
  const prev = previousContent == null ? null : parseRevisionPage(stripConflictMarkers(previousContent));
  const blocks = parseMarkdownBlocks(body);
  const previousBlocks = prev ? parseMarkdownBlocks(prev.body) : null;
  const titleChanged = !!prev && (prev.meta.title || "") !== (meta.title || "");
  return { meta, body, blocks: markChangedBlocks(blocks, previousBlocks), titleChanged };
}
