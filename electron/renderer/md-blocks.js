// Markdown → block list, for pasting markdown into a page. Mirrors the block
// subset parsed by core/src/blocks.rs (headings, lists, todo, quote, code
// fences, divider, standalone image / page-link lines, paragraphs).
import { isCaptionableBlock, parseCaptionMarker } from "./caption-block.js";

/** Marker shared with core/src/blocks.rs for an empty spacing paragraph. */
export const EMPTY_PARAGRAPH_MARKER = "<!-- Space -->";

function isEmptyParagraphMarker(line) {
  const t = String(line ?? "").trim().toLowerCase();
  // Earlier dev builds wrote `<!-- empty -->`; accept case variants too.
  return t === EMPTY_PARAGRAPH_MARKER.toLowerCase() || t === "<!-- empty -->";
}

const LIST_DEPTH = (line) => {
  let n = 0;
  for (const ch of line) {
    if (ch === " ") n += 1;
    else if (ch === "\t") n += 4;
    else break;
  }
  return Math.min(8, Math.floor(n / 2));
};

/**
 * @param {string} md
 * @returns {Array<{type:string, text:string, checked?:boolean, depth?:number, lang?:string}>}
 */
export function parseMarkdownBlocks(md) {
  const trimmed = String(md ?? "").replace(/^\n+/, "");
  if (!trimmed.trim()) return [];
  const lines = trimmed.replace(/\n+$/, "").split("\n");
  const blocks = [];
  let para = [];
  const flush = () => {
    if (para.length) {
      blocks.push({ type: "paragraph", text: para.join("\n") });
      para = [];
    }
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trimStart();

    // Caption metadata line attaches to the immediately preceding captionable block.
    if (para.length === 0) {
      const caption = parseCaptionMarker(t);
      if (caption !== null && blocks.length && isCaptionableBlock(blocks[blocks.length - 1])) {
        blocks[blocks.length - 1].caption = caption;
        i++;
        continue;
      }
    }

    // Fenced code block (``` or ~~~), optional language.
    if (t.startsWith("```") || t.startsWith("~~~")) {
      flush();
      const fence = t.slice(0, 3);
      const info = t.slice(3).trim();
      const body = [];
      let j = i + 1;
      while (j < lines.length && !lines[j].trimStart().startsWith(fence)) { body.push(lines[j]); j++; }
      const block = info === "table" ? { type: "table", text: body.join("\n") }
        : info === "spoiler" ? { type: "spoiler", text: body.join("\n") }
        : { type: "code", text: body.join("\n") };
      if (block.type === "code" && info) {
        const tokens = info.split(/\s+/).filter(Boolean);
        let lineNumbers = false;
        let previewOnly = false;
        while (tokens.length) {
          if (tokens[tokens.length - 1] === "linenos" && !lineNumbers) { lineNumbers = true; tokens.pop(); }
          else if (tokens[tokens.length - 1] === "preview" && !previewOnly) { previewOnly = true; tokens.pop(); }
          else break;
        }
        if (tokens[0]) block.lang = tokens[0];
        if (lineNumbers) block.line_numbers = true;
        if (previewOnly) block.preview_only = true;
      }
      blocks.push(block);
      i = j < lines.length ? j + 1 : lines.length;
      continue;
    }

    // Containers: `::: columns` (with `::: column [weight]` sections) and
    // `::: box [variant] [title]` cards; they may nest (boxes in columns,
    // columns in boxes). Mirrors core/src/blocks/markdown.rs.
    if (t === "::: columns" || t === "::: box" || t.startsWith("::: box ")) {
      const parsed = parseContainerBlocks(lines, i);
      if (parsed) {
        flush();
        blocks.push(...parsed.blocks);
        i = parsed.next;
        continue;
      }
    }

    if (t.trim() === "") { flush(); i++; continue; }
    if (isEmptyParagraphMarker(t)) { flush(); blocks.push({ type: "paragraph", text: "" }); i++; continue; }

    // Standalone image line.
    if (t.startsWith("![") && /^!\[[^\]]*\]\(assets\/[^)\s]+\)(\{[^}]*\})?\s*$/.test(t)) {
      flush();
      blocks.push({ type: "image", text: t.trimEnd() });
      i++; continue;
    }

    // Standalone audio line.
    if (/^\[audio\]\(assets\/[^)\s]+\)\s*$/.test(t)) {
      flush();
      blocks.push({ type: "audio", text: t.trimEnd() });
      i++; continue;
    }

    // Standalone local video line.
    if (/^\[video\]\(assets\/[^)\s]+\)\s*$/.test(t)) {
      flush();
      blocks.push({ type: "video", text: t.trimEnd() });
      i++; continue;
    }

    // Standalone external link/embed line.
    if (/^\[link:(card|url|title|embed)\]\s+\S+\s+\{[\s\S]*\}$/.test(t)) {
      flush();
      blocks.push({ type: "link", text: t.trimEnd() });
      i++; continue;
    }

    // Standalone page link [[id]].
    if (/^\[\[[A-Za-z0-9_-]+\]\]$/.test(t.trim())) {
      flush();
      blocks.push({ type: "pagelink", text: t.trim() });
      i++; continue;
    }

    // Divider: 3+ dashes.
    if (/^-{3,}$/.test(t.trim())) {
      flush();
      blocks.push({ type: "divider", text: "" });
      i++; continue;
    }

    // Step break (Slides): 3+ pluses.
    if (/^\+{3,}$/.test(t.trim())) {
      flush();
      blocks.push({ type: "step", text: "" });
      i++; continue;
    }

    // Headings.
    const hm = /^(#{1,4}) (.*)$/.exec(t);
    if (hm) {
      flush();
      blocks.push({ type: `h${hm[1].length}`, text: hm[2].trim() });
      i++; continue;
    }

    // Quote.
    if (t.startsWith("> ")) { flush(); blocks.push({ type: "quote", text: t.slice(2).trim() }); i++; continue; }
    if (t === ">") { flush(); blocks.push({ type: "quote", text: "" }); i++; continue; }

    // Todo: `[] task`, `[x] task`, `- [] task`, `- [ ] task`, ...
    {
      const todo = todoInputRule(t);
      if (todo) {
        flush();
        const block = { type: "todo", text: todo.text, checked: todo.checked };
        const depth = LIST_DEPTH(line);
        if (depth > 0) block.depth = depth;
        blocks.push(block);
        i++; continue;
      }
    }
    // Todo.
    let m = /^[-*] \[( |x|X)\] (.*)$/.exec(t);
    if (m) {
      flush();
      const block = { type: "todo", text: m[2], checked: m[1].toLowerCase() === "x" };
      const depth = LIST_DEPTH(line);
      if (depth > 0) block.depth = depth;
      blocks.push(block);
      i++; continue;
    }

    // Bullet.
    m = /^[-*] (.*)$/.exec(t);
    if (m) {
      flush();
      const block = { type: "bullet", text: m[1] };
      const depth = LIST_DEPTH(line);
      if (depth > 0) block.depth = depth;
      blocks.push(block);
      i++; continue;
    }

    // Numbered.
    m = /^\d+[.)] (.*)$/.exec(t);
    if (m) {
      flush();
      const block = { type: "numbered", text: m[1] };
      const depth = LIST_DEPTH(line);
      if (depth > 0) block.depth = depth;
      blocks.push(block);
      i++; continue;
    }

    para.push(line);
    i++;
  }
  flush();
  return blocks;
}

/** True when a pasted string looks like it contains block-level markdown. */
export function looksLikeMarkdown(text) {
  const s = String(text ?? "");
  if (s.includes("\n")) return true;
  const t = s.trimStart();
  return /^(#{1,4} )/.test(t) || /^[-*] \[[ xX]\] /.test(t) || /^[-*] /.test(t) || /^\d+[.)] /.test(t) || /^> /.test(t) || /^-{3,}$/.test(t) || /^```/.test(t) || /^::: /.test(t) || /^!\[[^\]]*\]\(assets\//.test(t) || /^\[audio\]\(assets\//.test(t) || /^\[video\]\(assets\//.test(t) || /^\[\[[A-Za-z0-9_-]+\]\]$/.test(t);
}

/** Optional fields a parsed markdown block can carry beyond `{type, text}`. */
const PARSED_BLOCK_EXTRA_FIELDS = [
  "checked", "depth", "lang", "line_numbers", "preview_only", "caption",
  "columns", "column", "column_group", "column_weight",
  "box_group", "box_variant", "box_title",
];

/**
 * Turn a block parsed from pasted markdown (`parseMarkdownBlocks`) into an
 * editor block, keeping the optional block fields and container metadata
 * (`::: columns` / `::: box`) so pasted containers stay grouped.
 * @param {any} parsed
 * @returns {any}
 */
export function parsedBlockToEditor(parsed) {
  const out = { type: parsed.type, text: parsed.text };
  for (const key of PARSED_BLOCK_EXTRA_FIELDS) {
    const value = parsed[key];
    if (value === undefined) continue;
    if (key === "checked" && parsed.type !== "todo") continue;
    if (key === "depth" && !value) continue;
    out[key] = value;
  }
  return out;
}

/**
 * Checkbox input rule: text starting with `[] `, `[x] `, `[X] `, or the
 * classic `- [ ] ` / `* [x] ` prefix becomes a to-do item.
 * Returns `{ checked, text }` (text after the prefix) or null.
 */
export function todoInputRule(text) {
  const s = String(text ?? "");
  const m = /^(?:[-*] )?\[( |x|X)?\] (.*)$/.exec(s);
  if (!m) return null;
  return { checked: m[1] === "x" || m[1] === "X", text: m[2] };
}

let containerSeq = 0;
function nextContainerId(prefix) {
  containerSeq += 1;
  return `${prefix}-${containerSeq}`;
}

function isBoxOpenLine(lt) {
  return lt === "::: box" || lt.startsWith("::: box ");
}
function isContainerOpenLine(lt) {
  return lt === "::: columns" || isBoxOpenLine(lt);
}
function isColumnOpenLine(lt) {
  return lt === "::: column" || lt.startsWith("::: column ");
}
function normalizeBoxVariant(word) {
  const w = String(word || "").trim().toLowerCase();
  if (w === "tip" || w === "hint") return "tip";
  if (w === "warn" || w === "warning" || w === "caution") return "warn";
  if (w === "success" || w === "ok" || w === "done") return "success";
  if (w === "danger" || w === "error" || w === "important") return "danger";
  return "note";
}
/** Parse a `::: box [variant] [title]` header line → `{ variant, title }`. */
export function parseBoxHeader(lt) {
  const rest = lt.replace(/^::: box\s*/, "").trim();
  if (!rest) return { variant: "note", title: "" };
  const sp = rest.search(/\s/);
  const first = sp < 0 ? rest : rest.slice(0, sp);
  const after = sp < 0 ? "" : rest.slice(sp).trim();
  if (/^(note|tip|hint|warn|warning|caution|success|ok|done|danger|error|important)$/i.test(first)) {
    return { variant: normalizeBoxVariant(first), title: after };
  }
  return { variant: "note", title: rest };
}
function parseColumnWeightClient(lt) {
  const m = /^::: column\s+(\d+)/.exec(lt);
  const n = m ? Number(m[1]) : 1;
  return Math.max(1, Math.min(4, Number.isFinite(n) ? n : 1));
}

/** Index of the matching `:::` closer for a container opened at `start`. */
function findContainerEnd(lines, start) {
  const stack = [lines[start].trim() === "::: columns" ? "columns" : "box"];
  for (let j = start + 1; j < lines.length; j++) {
    const lt = lines[j].trim();
    if (isBoxOpenLine(lt)) stack.push("box");
    else if (lt === "::: columns") stack.push("columns");
    else if (isColumnOpenLine(lt) && stack[stack.length - 1] === "columns") stack.push("column");
    else if (lt === ":::") {
      stack.pop();
      if (stack.length === 0) return j;
    }
  }
  return -1;
}

function parseContainerBlocks(lines, start) {
  const head = lines[start].trim();
  const end = findContainerEnd(lines, start);
  if (end < 0) return null;
  const body = lines.slice(start + 1, end);
  const next = end + 1;
  if (isBoxOpenLine(head)) {
    const { variant, title } = parseBoxHeader(head);
    if (!body.some((l) => l.trim())) return { blocks: [], next };
    const group = nextContainerId("box");
    const inner = parseMarkdownBlocks(body.join("\n"));
    return {
      blocks: inner.map((b) => ({ ...b, box_group: group, box_variant: variant, box_title: title })),
      next,
    };
  }
  // `::: columns` with `::: column [weight]` sections.
  const sections = [];
  const stack = ["columns"];
  let open = null;
  for (let i = 0; i < body.length; i++) {
    const lt = body[i].trim();
    if (isBoxOpenLine(lt)) stack.push("box");
    else if (lt === "::: columns") stack.push("columns");
    else if (isColumnOpenLine(lt) && stack[stack.length - 1] === "columns") {
      if (open) sections.push({ weight: open.weight, lines: body.slice(open.start, i) });
      stack.push("column");
      open = { weight: parseColumnWeightClient(lt), start: i + 1 };
    } else if (lt === ":::") {
      const top = stack.pop();
      if (top === "column" && open) {
        sections.push({ weight: open.weight, lines: body.slice(open.start, i) });
        open = null;
      } else if (top === "columns" && stack.length === 0) {
        break;
      }
    }
  }
  if (open) sections.push({ weight: open.weight, lines: body.slice(open.start, body.length) });
  if (!sections.length) return { blocks: parseMarkdownBlocks(body.join("\n")), next };
  if (sections.length === 1) return { blocks: parseMarkdownBlocks(sections[0].lines.join("\n")), next };
  const take = Math.min(4, sections.length);
  const n = take;
  const group = nextContainerId("col");
  const out = [];
  const pushSection = (sec, ci) => {
    let inner = parseMarkdownBlocks(sec.lines.join("\n"));
    if (!inner.length) inner = [{ type: "paragraph", text: "" }];
    for (const b of inner) out.push({ ...b, columns: n, column: ci, column_group: group, column_weight: sec.weight });
  };
  sections.slice(0, take).forEach((sec, ci) => pushSection(sec, ci));
  sections.slice(take).forEach((sec) => pushSection(sec, n - 1));
  return { blocks: out, next };
}
