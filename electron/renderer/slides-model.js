// Pure model for Slides pages: markdown blocks split into slides by divider
// (`---`) blocks, plus adaptive layout and grouping helpers.
export const SLIDES_PAGE_TYPE = "slides";

export function isSlidesPageData(data) {
  return !!(data && data.properties && data.properties.page_type === SLIDES_PAGE_TYPE);
}

function isMeaningfulBlock(block) {
  if (!block || typeof block !== "object") return false;
  if (block.type === "divider") return false;
  if (typeof block.text === "string") return block.text.trim() !== "";
  return true;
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

const isListType = (type) => type === "bullet" || type === "numbered" || type === "todo";

/** Group a slide's blocks: consecutive images -> image grid, consecutive list
 *  items -> list group, everything else stays one group per block. */
export function groupSlideBlocks(blocks) {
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

const HEADING_TYPES = new Set(["h1", "h2", "h3", "h4"]);

/** Adaptive slide layout: title, section, image-grid, cards, media, content or empty. */
export function slideLayoutFor(blocks) {
  const meaningful = (Array.isArray(blocks) ? blocks : []).filter(isMeaningfulBlock);
  if (!meaningful.length) return "empty";
  const groups = groupSlideBlocks(meaningful);
  if (groups.some((g) => g.kind === "images" && g.blocks.length >= 2)) return "image-grid";
  if (meaningful.length === 1 && meaningful[0].type === "h1") return "title";
  if (meaningful.length === 1 && HEADING_TYPES.has(meaningful[0].type)) return "section";
  const hasMedia = meaningful.some((b) => b.type === "image" || b.type === "video" || b.type === "drawing");
  const bodyGroups = groups.filter((g) => !HEADING_TYPES.has(g.kind));
  if (!hasMedia && bodyGroups.length >= 2) return "cards";
  if (hasMedia) return "media";
  return "content";
}

/** Starter blocks for a newly created Slides page. */
export function defaultSlidesBlocks() {
  return [
    { type: "h1", text: "Welcome to your presentation" },
    { type: "paragraph", text: "Use a standalone --- line on its own to start a new slide." },
    { type: "divider", text: "" },
    { type: "h2", text: "Next slide" },
    { type: "bullet", text: "Add bullet points or images" },
    { type: "bullet", text: "Consecutive images become an image grid" },
  ];
}
