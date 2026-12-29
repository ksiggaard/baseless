// Pure helpers for the presenter (second screen) window: keyboard command
// mapping, state normalization and slide/step counter formatting.

export const PRESENTER_COMMANDS = ["next", "prev", "first", "last", "goto", "close"];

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
  return {
    pageId: typeof src.pageId === "string" ? src.pageId : "",
    pageTitle: typeof src.pageTitle === "string" && src.pageTitle.trim() ? src.pageTitle.trim() : "Slides",
    index, stepIndex, slideCount, stepCount,
    notes: typeof src.notes === "string" ? src.notes : "",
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
