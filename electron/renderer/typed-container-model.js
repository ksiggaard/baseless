// Typed container markdown in the block editor: when a paragraph becomes a
// closing `:::` line and the blocks before it are typed container lines
// (`::: box …`, `::: columns` + `::: column` sections, nested), convert the
// range into real blocks with container metadata by re-parsing the typed
// markdown through the shared paste parser (md-blocks.js).
import { parseMarkdownBlocks, parsedBlockToEditor, parseBoxHeader } from "./md-blocks.js";

/** Markdown line(s) for one editor block, used to rebuild the typed range. */
export function blockMarkdownForContainer(block) {
  const t = String(block?.text ?? "");
  const depth = Math.max(0, Math.min(8, Number(block?.depth) || 0));
  const indent = "  ".repeat(depth);
  switch (block?.type) {
    case "paragraph": return t;
    case "h1": return `# ${t}`;
    case "h2": return `## ${t}`;
    case "h3": return `### ${t}`;
    case "h4": return `#### ${t}`;
    case "bullet": return `${indent}- ${t}`;
    case "numbered": return `${indent}1. ${t}`;
    case "todo": return `${indent}- [${block.checked ? "x" : " "}] ${t}`;
    case "quote": return `> ${t}`;
    case "spoiler": return "```spoiler\n" + t + "\n```";
    case "code": {
      const info = [block.lang || "", block.line_numbers ? "linenos" : "", block.preview_only ? "preview" : ""].filter(Boolean).join(" ");
      return "```" + info + "\n" + t + "\n```";
    }
    case "divider": return "---";
    case "step": return "+++";
    case "table": return "```table\n" + t + "\n```";
    default: return t;
  }
}

function containerKind(trimmed) {
  if (trimmed === "::: box" || trimmed.startsWith("::: box ")) return "box";
  if (trimmed === "::: columns") return "columns";
  if (trimmed === "::: column" || trimmed.startsWith("::: column ")) return "column";
  return null;
}

function markdownLineForBlock(block) {
  const trimmed = String(block?.text ?? "").trim();
  // Typed delimiter/header lines stay verbatim whatever block type they are
  // in (e.g. a `:::` typed in a list item still closes the container).
  if (trimmed === ":::" || containerKind(trimmed)) return trimmed;
  return blockMarkdownForContainer(block);
}

/**
 * Convert the typed container that ends at `closerBlock` (a text block whose
 * content is `:::`).
 *
 * Scans backwards for the matching opener (`::: box …` or `::: columns`),
 * re-parses the typed lines through `parseMarkdownBlocks`, and returns
 * `{ start, end, replacement, focusUid }` where `replacement` are the parsed
 * blocks (with container metadata and fresh `__uid`s) that replace
 * `blocks[start..end]` (inclusive). Returns null when `closerBlock` is not a
 * `:::` closer or the typed text is not a well-formed container.
 */
export function typedContainerConversion(closerBlock, blocks, opts = {}) {
  const list = Array.isArray(blocks) ? blocks : [];
  if (!closerBlock || String(closerBlock.text ?? "").trim() !== ":::") return null;
  const closerIdx = list.indexOf(closerBlock);
  if (closerIdx <= 0) return null;

  // Backwards balance: CLOSE (-1) / OPEN (+1). The matching opener is where
  // the running sum returns to 0; it must be a `::: box` or `::: columns`
  // opener (a `::: column` returning to 0 means a lone column section).
  let balance = 0;
  let openerIdx = -1;
  let openerKind = null;
  for (let j = closerIdx; j >= 0; j--) {
    const trimmed = String(list[j]?.text ?? "").trim();
    const kind = containerKind(trimmed);
    if (trimmed === ":::") balance -= 1;
    else if (kind) balance += 1;
    if (j < closerIdx && balance === 0) {
      if (kind === "box" || kind === "columns") { openerIdx = j; openerKind = kind; }
      break;
    }
  }
  if (openerIdx < 0 || !openerKind) return null;

  const range = list.slice(openerIdx, closerIdx + 1);
  if (range.some((b) => b && ((b.columns || 0) >= 2 || b.box_group))) {
    // Typed delimiters around blocks that are already real containers would
    // be ambiguous — leave the text alone.
    return null;
  }
  const md = range.map(markdownLineForBlock).join("\n\n");
  const parsed = parseMarkdownBlocks(md);
  const nextUid = () => (typeof opts.newUid === "function" ? opts.newUid() : undefined);
  let replacement;
  if (!parsed.length) {
    // An empty box (`::: box` then `:::`) parses to nothing — keep one empty
    // paragraph block inside the box so it stays editable.
    if (openerKind !== "box") return null;
    const openerLine = String(list[openerIdx]?.text ?? "").trim();
    const { variant, title } = parseBoxHeader(openerLine);
    const gid = typeof opts.newGroupId === "function" ? opts.newGroupId() : `box-${Date.now().toString(36)}`;
    replacement = [{ __uid: nextUid(), type: "paragraph", text: "", box_group: gid, box_variant: variant, box_title: title }];
  } else {
    const containerMetadata = parsed.some((p) => p.box_group || (p.columns || 0) >= 2);
    if (!containerMetadata) return null;
    replacement = parsed.map((p) => {
      const nb = parsedBlockToEditor(p);
      nb.__uid = nextUid();
      return nb;
    });
  }
  return {
    start: openerIdx,
    end: closerIdx,
    replacement,
    focusUid: replacement[replacement.length - 1].__uid,
  };
}

/**
 * Conversion triggered by editing any block: look forward from the edited
 * block for a `:::` closer whose balanced span (from a `::: box` / `::: columns`
 * opener) contains the edited block, and convert it. This handles a typed
 * skeleton that only becomes valid after later edits (e.g. typing content
 * above pre-typed `:::` lines, or typing the header after the closer).
 * Stops at a slide divider (`divider` / `step`) or the end of the list.
 */
export function typedContainerForEdit(editedBlock, blocks, opts = {}) {
  const list = Array.isArray(blocks) ? blocks : [];
  const index = list.indexOf(editedBlock);
  if (index < 0) return null;
  // Cap the forward scan so a page with stray `:::` text far below does not
  // make every keystroke walk the whole document.
  const end = Math.min(list.length, index + 200);
  for (let j = index; j < end; j++) {
    const b = list[j];
    if (!b || b.type === "divider" || b.type === "step") break;
    if (String(b.text ?? "").trim() !== ":::") continue;
    const converted = typedContainerConversion(b, list, opts);
    if (converted && converted.start <= index && index <= converted.end) return converted;
  }
  return null;
}
