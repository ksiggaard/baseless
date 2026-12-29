// Pure block-level three-way merge for concurrent page edits (two windows or
// external file changes). Blocks are serialized as one-line JSON records and
// merged with the existing line-based three-way merge, then parsed back into
// plain block objects (runtime __uid keys are never kept/saved).
import { threeWayMerge } from "./merge-model.js";

function stableBlock(block) {
  const out = {};
  const src = block && typeof block === "object" ? block : {};
  for (const key of Object.keys(src).sort()) {
    if (key.startsWith("__")) continue;
    out[key] = src[key];
  }
  return out;
}

function encodeBlocks(blocks) {
  return (Array.isArray(blocks) ? blocks : [])
    .filter((b) => b && typeof b === "object")
    .map((b) => JSON.stringify(stableBlock(b)))
    .join("\n");
}

function decodeBlocks(text) {
  return String(text ?? "")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      try {
        const obj = JSON.parse(line);
        return obj && typeof obj === "object" ? stableBlock(obj) : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function mergeTitle(base, local, remote) {
  const b = String(base ?? "");
  const l = String(local ?? "");
  const r = String(remote ?? "");
  if (l === r) return { title: l, conflict: null };
  if (l === b) return { title: r, conflict: null };
  if (r === b) return { title: l, conflict: null };
  return { title: l, conflict: { base: b, local: l, remote: r } };
}

function versionOf(v) {
  const o = v && typeof v === "object" ? v : {};
  return { title: String(o.title ?? ""), blocks: Array.isArray(o.blocks) ? o.blocks.filter((b) => b && typeof b === "object").map(stableBlock) : [] };
}

/** Block-level three-way merge of base/local/remote page versions
 *  (`{title, blocks}`). Returns chunks, conflict list, merged title and
 *  titleConflict. Use `resolvePageMerge` once every conflict is chosen. */
export function mergePageModels({ base = {}, local = {}, remote = {} } = {}) {
  const b = versionOf(base);
  const l = versionOf(local);
  const r = versionOf(remote);
  const t = mergeTitle(b.title, l.title, r.title);
  const rawChunks = threeWayMerge({ base: encodeBlocks(b.blocks), local: encodeBlocks(l.blocks), remote: encodeBlocks(r.blocks) });
  const chunks = [];
  const conflicts = [];
  for (const ch of rawChunks) {
    if (ch.type === "text") {
      const blocks = decodeBlocks(ch.text);
      if (blocks.length) chunks.push({ type: "blocks", blocks });
    } else if (ch.type === "conflict") {
      const conflict = {
        type: "conflict",
        id: ch.id,
        baseBlocks: decodeBlocks(ch.base),
        localBlocks: decodeBlocks(ch.local),
        remoteBlocks: decodeBlocks(ch.remote),
      };
      chunks.push(conflict);
      conflicts.push(conflict);
    }
  }
  return {
    title: t.title,
    titleConflict: t.conflict,
    chunks,
    conflicts,
    clean: !t.conflict && conflicts.length === 0,
  };
}

/** Resolve a merged model into `{title, blocks}`. Returns null while any
 *  block conflict (or title conflict) still lacks a choice. */
export function resolvePageMerge(merged, { titleChoice = null, choices = {} } = {}) {
  if (!merged) return null;
  let title = merged.title;
  if (merged.titleConflict) {
    if (titleChoice === "local") title = merged.titleConflict.local;
    else if (titleChoice === "remote") title = merged.titleConflict.remote;
    else return null;
  }
  const blocks = [];
  for (const ch of merged.chunks || []) {
    if (!ch) continue;
    if (ch.type === "blocks") { blocks.push(...(ch.blocks || []).map(stableBlock)); continue; }
    if (ch.type === "conflict") {
      const choice = Array.isArray(choices) ? choices[ch.id] : choices?.[ch.id];
      if (choice === "local") blocks.push(...(ch.localBlocks || []).map(stableBlock));
      else if (choice === "remote") blocks.push(...(ch.remoteBlocks || []).map(stableBlock));
      else if (choice === "both") blocks.push(...(ch.localBlocks || []).map(stableBlock), ...(ch.remoteBlocks || []).map(stableBlock));
      else return null;
    }
  }
  return { title, blocks };
}
