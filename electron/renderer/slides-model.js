// Pure model for Slides pages: markdown blocks split into slides by divider
// (`---`) blocks, plus step breaks (`+++`), per-slide settings, adaptive and
// explicit layouts, columns and navigation helpers.
import { parseLinkLine, youtubeId } from "./link-block.js";

export const SLIDES_PAGE_TYPE = "slides";

export const SLIDE_SETTINGS_LANG = "slide";
export const SLIDE_LAYOUT_INFO = [
  { id: "auto", label: "Auto", hint: "Choose a layout from the slide content" },
  { id: "title", label: "Title", hint: "Large centered title" },
  { id: "section", label: "Section", hint: "Centered section heading" },
  { id: "content", label: "Content", hint: "Heading and top-aligned body" },
  { id: "media", label: "Media", hint: "Heading with a large image, video or drawing" },
  { id: "split", label: "Text + media", hint: "Text on the left, media on the right" },
  { id: "media-left", label: "Media + text", hint: "Media on the left, text on the right" },
  { id: "sidebar-left", label: "Sidebar left", hint: "Narrow sidebar on the left with wide main content beside it" },
  { id: "sidebar-right", label: "Sidebar right", hint: "Narrow sidebar on the right with wide main content beside it" },
  { id: "columns-2", label: "2 columns", hint: "Distribute content into two equal columns" },
  { id: "columns-3", label: "3 columns", hint: "Distribute content into three equal columns" },
  { id: "columns-4", label: "4 columns", hint: "Distribute content into four equal columns" },
  { id: "comparison", label: "Comparison", hint: "Two side-by-side columns, each starting with its own heading" },
  { id: "cards", label: "Cards", hint: "Body blocks as a grid of cards" },
  { id: "image-grid", label: "Image grid", hint: "Consecutive images in a grid" },
  { id: "full-image", label: "Full image", hint: "Edge-to-edge image with a caption overlay" },
  { id: "quote", label: "Quote", hint: "Centered pull quote" },
  { id: "statement", label: "Statement", hint: "Large centered statement text" },
  { id: "center", label: "Center", hint: "Center content vertically and horizontally" },
  { id: "cover", label: "Cover", hint: "Centered cover title — great over a background image" },
];
export const SLIDE_LAYOUTS = SLIDE_LAYOUT_INFO.map((l) => l.id);
export const SLIDE_TRANSITIONS = ["slide", "push", "fade", "zoom", "cover", "flip", "blur", "rise", "wipe", "none"];
export const DEFAULT_SLIDE_TRANSITION = "slide";

export function isSlidesPageData(data) {
  return !!(data && data.properties && data.properties.page_type === SLIDES_PAGE_TYPE);
}

/** True for the fenced ```slide JSON settings block. */
export function isSlideSettingsBlock(block) {
  return !!(block && block.type === "code" && String(block.lang || "").trim() === SLIDE_SETTINGS_LANG);
}

function isMeaningfulBlock(block) {
  if (!block || typeof block !== "object") return false;
  if (block.type === "divider" || block.type === "step") return false;
  if (isSlideSettingsBlock(block)) return false;
  if (typeof block.text === "string") return block.text.trim() !== "";
  return true;
}

/** Normalize a slide settings object. Unknown keys, defaults and invalid
 *  values are dropped; an empty object means "all defaults". */
export function normalizeSlideSettings(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = {};
  if (typeof raw.layout === "string" && SLIDE_LAYOUTS.includes(raw.layout) && raw.layout !== "auto") out.layout = raw.layout;
  if (typeof raw.transition === "string" && SLIDE_TRANSITIONS.includes(raw.transition)) out.transition = raw.transition;
  if (raw.align === "left" || raw.align === "center") out.align = raw.align;
  if (typeof raw.background === "string" && raw.background.trim()) out.background = raw.background.trim();
  if (raw.backgroundFit === "cover" || raw.backgroundFit === "contain") out.backgroundFit = raw.backgroundFit;
  if (typeof raw.backgroundPosition === "string" && /^[\w\s%.-]+$/.test(raw.backgroundPosition.trim())) {
    out.backgroundPosition = raw.backgroundPosition.trim();
  }
  if (raw.backgroundDim !== undefined && raw.backgroundDim !== null && raw.backgroundDim !== "") {
    const dim = Number(raw.backgroundDim);
    if (Number.isFinite(dim)) out.backgroundDim = Math.max(0, Math.min(100, Math.round(dim)));
  }
  if (raw.backgroundGradient === "dark" || raw.backgroundGradient === "light") out.backgroundGradient = raw.backgroundGradient;
  if (raw.backgroundGradientStrength !== undefined && raw.backgroundGradientStrength !== null && raw.backgroundGradientStrength !== "") {
    const strength = Number(raw.backgroundGradientStrength);
    if (Number.isFinite(strength)) out.backgroundGradientStrength = Math.max(0, Math.min(100, Math.round(strength)));
  }
  if (typeof raw.notes === "string") {
    const notes = raw.notes.replace(/\r\n?/g, "\n").trim();
    if (notes) out.notes = notes;
  }
  return out;
}

/** Parse a ```slide code block. Returns null for non-settings or invalid JSON. */
export function parseSlideSettings(block) {
  if (!isSlideSettingsBlock(block)) return null;
  try {
    return normalizeSlideSettings(JSON.parse(block.text || ""));
  } catch {
    return null;
  }
}

/** Serialize settings as pretty JSON; empty settings serialize to "" so the
 *  caller can remove the block instead of keeping an empty one. */
export function serializeSlideSettings(settings) {
  const normalized = normalizeSlideSettings(settings) || {};
  if (!Object.keys(normalized).length) return "";
  return JSON.stringify(normalized, null, 2);
}

/** Merge a patch into existing settings. null/undefined/"" values delete a
 *  key; the result is normalized and never contains defaults. */
export function mergeSlideSettings(base, patch) {
  const merged = { ...(normalizeSlideSettings(base) || {}) };
  for (const [key, value] of Object.entries(patch || {})) {
    if (value === null || value === undefined || value === "") delete merged[key];
    else merged[key] = value;
  }
  return normalizeSlideSettings(merged) || {};
}

/** Settings for one slide's block list (the first ```slide code block). */
export function slideSettingsFor(blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  for (const b of list) {
    if (!isSlideSettingsBlock(b)) continue;
    return parseSlideSettings(b) || {};
  }
  return {};
}

/** Speaker notes stored in the slide settings block ("" when absent). */
export function slideNotesFor(blocks) {
  return slideSettingsFor(blocks).notes || "";
}

/** Short outline/title text for a slide, used by presenter controls.
 *  Prefers a heading, then the first meaningful text/media block. */
export function slideOutlineTitle(blocks) {
  const list = (Array.isArray(blocks) ? blocks : []).filter((b) => b && b.type !== "divider" && b.type !== "step" && !isSlideSettingsBlock(b));
  const textOf = (b) => (typeof b.text === "string" ? b.text.replace(/\s+/g, " ").trim() : "");
  for (const b of list) {
    if (/^h[1-4]$/.test(b.type) && textOf(b)) return textOf(b).slice(0, 120);
  }
  for (const b of list) {
    if (b.type === "image") return "Image";
    if (b.type === "inlinedb") return "Inline database";
    if (b.type === "video") return "Video";
    if (b.type === "audio") return "Audio";
    if (b.type === "drawing") return "Drawing";
    if (b.type === "math") return "Math";
    if (b.type === "graph") return "Graph";
    if (b.type === "table") return "Table";
    if (b.type === "pagelink" || b.type === "link") return "Link";
    if (textOf(b)) return textOf(b).slice(0, 120);
  }
  return "";
}

/** Explicit layout from the slide settings, or "auto" when unset. */
export function slideLayoutSettingsFor(blocks) {
  return slideSettingsFor(blocks).layout || "auto";
}

export function normalizeSlideTransition(value) {
  return typeof value === "string" && SLIDE_TRANSITIONS.includes(value) ? value : null;
}

/** Transition used when moving into a slide: its own setting overrides the
 *  page-level default, which falls back to the standard slide transition. */
export function resolveSlideTransition(blocks, pageDefault = DEFAULT_SLIDE_TRANSITION) {
  const settings = slideSettingsFor(blocks);
  if (settings.transition) return settings.transition;
  return normalizeSlideTransition(pageDefault) || DEFAULT_SLIDE_TRANSITION;
}

function slideRanges(blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  const ranges = [];
  let start = 0;
  let has = false;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b && b.type === "divider") {
      if (has) ranges.push({ start, end: i });
      start = i + 1;
      has = false;
    } else if (isMeaningfulBlock(b)) {
      has = true;
    }
  }
  if (has) ranges.push({ start, end: list.length });
  return ranges;
}

/** Block range `[start, end)` for a slide index (null when out of range). */
export function slideBlockRange(blocks, slideIndex) {
  const ranges = slideRanges(blocks);
  const idx = Math.trunc(Number(slideIndex));
  if (!Number.isFinite(idx) || idx < 0 || idx >= ranges.length) return null;
  return { ...ranges[idx] };
}

/** Split page blocks into slides; divider blocks are omitted from slide bodies.
 *  Leading, trailing and repeated dividers never create empty slides. */
export function splitSlides(blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  const ranges = slideRanges(list);
  if (!ranges.length) return [{ index: 0, blocks: [] }];
  return ranges.map((r, index) => ({
    index,
    blocks: list.slice(r.start, r.end).filter((b) => b && b.type !== "divider"),
  }));
}

/** Reorder whole slides: move the slide at `fromIndex` to `toIndex` and
 *  rebuild canonical `---` separators between slides. Content blocks (settings,
 *  steps, columns, etc.) travel with their slide; the input array is untouched. */
export function reorderSlides(blocks, fromIndex, toIndex) {
  const list = Array.isArray(blocks) ? blocks : [];
  const slides = splitSlides(list);
  const from = Math.trunc(Number(fromIndex));
  const to = Math.trunc(Number(toIndex));
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || from >= slides.length || to < 0 || to >= slides.length || from === to) {
    return list.slice();
  }
  const ordered = slides.map((slide) => slide.blocks.slice());
  const [moved] = ordered.splice(from, 1);
  ordered.splice(to, 0, moved);
  const dividers = list.filter((b) => b && b.type === "divider");
  const out = [];
  ordered.forEach((content, i) => {
    if (i > 0) out.push(dividers[i - 1] || { type: "divider", text: "" });
    out.push(...content);
  });
  return out;
}

/** Move a slide by a relative delta (e.g. -1 up, +1 down), clamped/no-op at edges. */
export function moveSlide(blocks, index, delta) {
  const from = Math.trunc(Number(index));
  const step = Math.trunc(Number(delta));
  if (!Number.isFinite(from) || !Number.isFinite(step) || step === 0) return reorderSlides(blocks, -1, -1);
  return reorderSlides(blocks, from, from + step);
}

/** Slide index for the block at `blockIndex` (a divider previews the next slide). */
export function slideIndexForBlock(blocks, blockIndex) {
  const list = Array.isArray(blocks) ? blocks : [];
  const ranges = slideRanges(list);
  if (!ranges.length) return 0;
  const idx = Math.trunc(Number(blockIndex));
  if (!Number.isFinite(idx)) return 0;
  const inside = ranges.findIndex((r) => idx >= r.start && idx < r.end);
  if (inside >= 0) return inside;
  const next = ranges.findIndex((r) => r.start > idx);
  if (next >= 0) return next;
  let prev = 0;
  for (let i = 0; i < ranges.length; i++) if (ranges[i].end <= idx) prev = i;
  return prev;
}

/** Split one slide's blocks into reveal steps on `step` (+++) blocks.
 *  Settings blocks and dividers are omitted; empty leading/trailing steps are
 *  dropped, and a slide always has at least one step. */
export function splitSlideSteps(blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  const chunks = [];
  let cur = [];
  for (const b of list) {
    if (!b) continue;
    if (b.type === "step") { chunks.push(cur); cur = []; continue; }
    if (b.type === "divider" || isSlideSettingsBlock(b)) continue;
    cur.push(b);
  }
  chunks.push(cur);
  const meaningful = chunks.filter((step) => step.some(isMeaningfulBlock));
  if (meaningful.length) return meaningful;
  const structural = chunks.find((step) => step.length);
  return [structural || []];
}

export function slideStepCount(blocks) {
  return splitSlideSteps(blocks).length;
}

/** Concatenated blocks visible up to and including `stepIndex`. */
export function slideBlocksUpToStep(blocks, stepIndex) {
  const steps = splitSlideSteps(blocks);
  const idx = Math.max(0, Math.min(steps.length - 1, Math.trunc(Number(stepIndex)) || 0));
  return steps.slice(0, idx + 1).flat();
}

function groupSlideBlocksBasic(blocks) {
  const out = [];
  let images = [];
  let lists = [];
  const flushImages = () => {
    if (images.length) { out.push({ kind: "images", blocks: images }); images = []; }
  };
  const flushLists = () => {
    if (lists.length) { out.push({ kind: "list", blocks: lists }); lists = []; }
  };
  for (const b of Array.isArray(blocks) ? blocks : []) {
    if (!isMeaningfulBlock(b)) continue;
    if (b.type === "image") {
      flushLists();
      images.push(b);
      continue;
    }
    flushImages();
    if (isListType(b.type)) {
      lists.push(b);
      continue;
    }
    flushLists();
    out.push({ kind: b.type, block: b });
  }
  flushImages();
  flushLists();
  return out;
}

/** A copy of a block without its box metadata (for grouping a box's inner blocks). */
function stripBox(b) {
  if (!b || (!b.box_group && !b.box_variant && !b.box_title)) return b;
  const { box_group, box_variant, box_title, ...rest } = b;
  return rest;
}

/** Split a row of blocks into a box-wrapped row? A box wrapping a whole
 *  column row means every block of the row shares the same box_group. */
function rowBoxGroup(rowBlocks) {
  if (!rowBlocks.length) return null;
  const g = rowBlocks[0].box_group || null;
  if (!g) return null;
  return rowBlocks.every((b) => (b.box_group || null) === g) ? g : null;
}

/** Group blocks (a column's blocks or a box's blocks or plain content):
 *  consecutive blocks sharing a box_group become a `box` group, otherwise
 *  basic groups (lists, images, single blocks). */
function groupSlideBlocksWithBoxes(blocks) {
  const out = [];
  const list = Array.isArray(blocks) ? blocks : [];
  let i = 0;
  while (i < list.length) {
    const b = list[i];
    if (b && b.box_group) {
      const group = b.box_group;
      const inner = [];
      let j = i;
      while (j < list.length && list[j].box_group === group) { inner.push(list[j]); j++; }
      out.push({
        kind: "box",
        variant: b.box_variant || "note",
        title: b.box_title || "",
        blocks: inner,
        children: groupSlideBlocksWithBoxes(inner.map(stripBox)),
      });
      i = j;
      continue;
    }
    let j = i;
    while (j < list.length && !(list[j] && list[j].box_group)) j++;
    out.push(...groupSlideBlocksBasic(list.slice(i, j)));
    i = j;
  }
  return out;
}

/** Group a slide's blocks: consecutive images -> image grid, consecutive list
 *  items -> list group, boxes (`::: box`) -> a box group (columns inside a box
 *  are a child columns group), manual column rows (`::: columns`) -> a columns
 *  group (with optional `weights`), everything else stays one group per block. */
export function groupSlideBlocks(blocks) {
  const meaningful = (Array.isArray(blocks) ? blocks : []).filter(isMeaningfulBlock);
  const out = [];
  let i = 0;
  while (i < meaningful.length) {
    const b = meaningful[i];
    if ((b.columns || 0) >= 2) {
      const n = b.columns;
      const group = b.column_group || null;
      const rowBlocks = [];
      let j = i;
      while (j < meaningful.length) {
        const next = meaningful[j];
        if ((next.columns || 0) !== n) break;
        if (group && next.column_group && next.column_group !== group) break;
        rowBlocks.push(next);
        j++;
      }
      const boxWrapper = rowBoxGroup(rowBlocks);
      const columns = [];
      const weights = [];
      for (let c = 0; c < n; c++) {
        const colBlocks = rowBlocks.filter((x) => (x.column || 0) === c);
        columns.push(groupSlideBlocksWithBoxes(colBlocks.map((x) => (boxWrapper ? { ...x, box_group: undefined, box_variant: undefined, box_title: undefined } : x))));
        const weightsInCol = colBlocks.map((x) => Number(x.column_weight) || 1);
        weights.push(Math.max(1, Math.min(4, Math.max(...weightsInCol, 1))));
      }
      const columnsGroup = { kind: "columns", columns, columnsCount: n, weights };
      if (boxWrapper) {
        const first = rowBlocks[0];
        out.push({
          kind: "box",
          variant: first.box_variant || "note",
          title: first.box_title || "",
          blocks: rowBlocks,
          children: [columnsGroup],
        });
      } else {
        out.push(columnsGroup);
      }
      i = j;
      continue;
    }
    if (b.box_group) {
      const group = b.box_group;
      const inner = [];
      let j = i;
      while (j < meaningful.length && (meaningful[j].columns || 0) < 2 && meaningful[j].box_group === group) {
        inner.push(meaningful[j]);
        j++;
      }
      out.push({
        kind: "box",
        variant: b.box_variant || "note",
        title: b.box_title || "",
        blocks: inner,
        children: groupSlideBlocksWithBoxes(inner.map(stripBox)),
      });
      i = j;
      continue;
    }
    let j = i;
    while (j < meaningful.length && (meaningful[j].columns || 0) < 2 && !meaningful[j].box_group) j++;
    out.push(...groupSlideBlocksBasic(meaningful.slice(i, j)));
    i = j;
  }
  return out;
}

const isListType = (type) => type === "bullet" || type === "numbered" || type === "todo";
const HEADING_TYPES = new Set(["h1", "h2", "h3", "h4"]);

/** Slide layout: an explicit settings layout wins, otherwise adaptive:
 *  title, section, image-grid, cards, media, content or empty. */
export function slideLayoutFor(blocks, settings = null) {
  const explicit = settings && typeof settings === "object"
    ? settings.layout
    : (Array.isArray(settings) ? slideSettingsFor(settings).layout : null);
  if (typeof explicit === "string" && explicit !== "auto" && SLIDE_LAYOUTS.includes(explicit)) return explicit;
  const meaningful = (Array.isArray(blocks) ? blocks : []).filter(isMeaningfulBlock);
  if (!meaningful.length) return "empty";
  const groups = groupSlideBlocks(meaningful);
  if (groups.some((g) => g.kind === "images" && g.blocks.length >= 2)) return "image-grid";
  if (meaningful.length === 1 && meaningful[0].type === "h1") return "title";
  if (meaningful.length === 1 && HEADING_TYPES.has(meaningful[0].type)) return "section";
  const hasLinkVideo = meaningful.some((b) => {
    if (!b || b.type !== "link") return false;
    const info = parseLinkLine(b.text || "");
    return !!info && info.style === "embed" && !!(info.meta?.videoId || youtubeId(info.url));
  });
  const hasMedia = hasLinkVideo || meaningful.some((b) => b.type === "image" || b.type === "video" || b.type === "drawing");
  // An explicit `::: box` already draws its own grouped card, so a slide with
  // a box is not auto-converted into a cards grid (cards layout still works
  // when chosen explicitly).
  const hasBox = meaningful.some((b) => !!b.box_group);
  const bodyGroups = groups.filter((g) => !HEADING_TYPES.has(g.kind));
  if (!hasMedia && !hasBox && bodyGroups.length >= 2) return "cards";
  if (hasMedia) return "media";
  return "content";
}

/** Starter blocks for a newly created Slides page. */
export function defaultSlidesBlocks() {
  return [
    { type: "h1", text: "Welcome to your presentation" },
    { type: "paragraph", text: "Use --- on its own line for a new slide, and +++ for the next step on the same slide." },
    { type: "divider", text: "" },
    { type: "h2", text: "Next slide" },
    { type: "bullet", text: "Add bullet points or images" },
    { type: "bullet", text: "Consecutive images become an image grid" },
  ];
}

/** Blocks to append for a new slide: a divider separator unless the page is
 *  empty or already ends in a divider, then an empty paragraph to type into. */
export function newSlideAppendPlan(blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  const last = list[list.length - 1];
  const out = [];
  if (list.length > 0 && !(last && last.type === "divider")) out.push({ type: "divider", text: "" });
  out.push({ type: "paragraph", text: "" });
  return out;
}
