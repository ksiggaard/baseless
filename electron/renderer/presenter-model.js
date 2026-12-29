// Pure helpers for the presenter (second screen) window: keyboard command
// mapping, state normalization and slide/step counter formatting.

export const PRESENTER_COMMANDS = ["next", "prev", "first", "last", "goto", "close", "notes"];

/** Named presenter-window layouts: how much space notes and previews take. */
export const PRESENTER_LAYOUTS = [
  { id: "slides", label: "Slides focus", hint: "Large current-slide preview with compact speaker notes beside it" },
  { id: "balanced", label: "Balanced", hint: "Equal space for speaker notes and slide previews" },
  { id: "notes", label: "Notes focus", hint: "Large speaker notes with compact slide previews" },
  { id: "stack", label: "Stacked", hint: "Slide previews across the top and speaker notes below" },
];

export function normalizePresenterLayout(value) {
  return PRESENTER_LAYOUTS.some((l) => l.id === value) ? value : "slides";
}

/** Keyboard key → presenter command (or null). */
export function presenterCommandFromKey(key) {
  const k = String(key ?? "");
  if (k === "ArrowRight" || k === "ArrowDown" || k === " " || k === "Spacebar" || k === "PageDown") return "next";
  if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") return "prev";
  if (k === "Home") return "first";
  if (k === "End") return "last";
  if (k === "Escape") return "close";
  return null;
}

/** Normalize a state payload pushed from the main slide window. */
export function normalizePresenterState(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const slideCount = Math.max(1, Math.trunc(Number(src.slideCount)) || 1);
  const stepCount = Math.max(1, Math.trunc(Number(src.stepCount)) || 1);
  const index = Math.max(0, Math.min(slideCount - 1, Math.trunc(Number(src.index)) || 0));
  const stepIndex = Math.max(0, Math.min(stepCount - 1, Math.trunc(Number(src.stepIndex)) || 0));
  const outline = (Array.isArray(src.outline) ? src.outline : [])
    .filter((it) => it && typeof it === "object")
    .map((it) => {
      const idx = Math.max(0, Math.min(slideCount - 1, Math.trunc(Number(it.index)) || 0));
      return { index: idx, title: typeof it.title === "string" && it.title.trim() ? it.title.trim() : `Slide ${idx + 1}` };
    });
  const themeVars = {};
  if (src.themeVars && typeof src.themeVars === "object" && !Array.isArray(src.themeVars)) {
    for (const [k, v] of Object.entries(src.themeVars)) {
      if (typeof k === "string" && k.startsWith("--") && typeof v === "string") themeVars[k] = v;
    }
  }
  const nextIndex = Number.isFinite(Number(src.nextIndex)) ? Math.trunc(Number(src.nextIndex)) : null;
  const nextOutline = nextIndex != null ? outline.find((o) => o.index === nextIndex) : null;
  const nextTitle = typeof src.nextTitle === "string" && src.nextTitle.trim()
    ? src.nextTitle.trim()
    : (nextOutline ? nextOutline.title : (nextIndex != null ? `Slide ${nextIndex + 1}` : ""));
  const notesEditable = src.notesEditable === true;
  return {
    pageId: typeof src.pageId === "string" ? src.pageId : "",
    pageTitle: typeof src.pageTitle === "string" && src.pageTitle.trim() ? src.pageTitle.trim() : "Slides",
    index, stepIndex, slideCount, stepCount,
    notes: typeof src.notes === "string" ? src.notes : "",
    notesEditable,
    slideHtml: typeof src.slideHtml === "string" ? src.slideHtml : "",
    nextHtml: typeof src.nextHtml === "string" ? src.nextHtml : "",
    nextNotes: typeof src.nextNotes === "string" ? src.nextNotes : "",
    nextIndex, nextTitle,
    outline,
    themeVars,
  };
}

/** Human counter for the presenter window. */
export function presenterCounter(state) {
  const s = state && typeof state === "object" ? state : {};
  const slideCount = Math.max(1, Math.trunc(Number(s.slideCount)) || 1);
  const index = Math.max(0, Math.min(slideCount - 1, Math.trunc(Number(s.index)) || 0));
  const base = `Slide ${index + 1} of ${slideCount}`;
  const stepCount = Math.max(1, Math.trunc(Number(s.stepCount)) || 1);
  if (stepCount <= 1) return base;
  const stepIndex = Math.max(0, Math.min(stepCount - 1, Math.trunc(Number(s.stepIndex)) || 0));
  return `${base} · Step ${stepIndex + 1} of ${stepCount}`;
}


/** Apply a lightweight Markdown formatting action to the speaker-notes
 *  source text. Returns the new text plus the selection to restore. */
export function applyNotesFormat(text, selectionStart, selectionEnd, action) {
  const src = String(text ?? "");
  const len = src.length;
  const clamp = (n) => Math.max(0, Math.min(len, Number.isFinite(Number(n)) ? Math.trunc(Number(n)) : 0));
  let start = clamp(selectionStart);
  let end = clamp(selectionEnd);
  if (end < start) [start, end] = [end, start];
  const act = String(action || "");
  const wrap = (marker, placeholder) => {
    const selected = src.slice(start, end);
    const body = selected || placeholder;
    const next = src.slice(0, start) + marker + body + marker + src.slice(end);
    const innerStart = start + marker.length;
    return { text: next, selectionStart: innerStart, selectionEnd: innerStart + body.length };
  };
  if (act === "bold") return wrap("**", "bold text");
  if (act === "italic") return wrap("*", "italic text");
  if (act === "code") return wrap("`", "code");

  const lineStart = src.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  let lineEnd = src.indexOf("\n", end);
  if (lineEnd < 0) lineEnd = src.length;
  const block = src.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  const empty = lines.length === 1 && lines[0] === "";
  if (act === "bullet" || act === "numbered" || act === "heading") {
    if (act === "heading") {
      const allHeading = lines.every((l) => /^##\s/.test(l));
      const nextLines = lines.map((l) => allHeading ? l.replace(/^##\s/, "") : /^##\s/.test(l) ? l : `## ${l}`);
      const nextBlock = nextLines.join("\n");
      return { text: src.slice(0, lineStart) + nextBlock + src.slice(lineEnd), selectionStart: lineStart, selectionEnd: lineStart + nextBlock.length };
    }
    const prefixRe = act === "bullet" ? /^-\s/ : /^\d+\.\s/;
    const allPrefixed = !empty && lines.every((l) => prefixRe.test(l));
    const nextLines = empty
      ? [act === "bullet" ? "- " : "1. "]
      : lines.map((l, i) => {
        if (allPrefixed) return l.replace(prefixRe, "");
        const bare = l.replace(/^(?:-\s|\d+\.\s)/, "");
        return act === "bullet" ? `- ${bare}` : `${i + 1}. ${bare}`;
      });
    const nextBlock = nextLines.join("\n");
    const next = src.slice(0, lineStart) + nextBlock + src.slice(lineEnd);
    return { text: next, selectionStart: lineStart, selectionEnd: lineStart + nextBlock.length };
  }
  return { text: src, selectionStart: start, selectionEnd: end };
}
