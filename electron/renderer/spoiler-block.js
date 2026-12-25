// Pure helpers for rendering hidden spoiler blocks as redaction bars.
// Deterministic widths keep the redacted layout stable across re-renders.

function seedFromText(text) {
  let h = 2166136261 >>> 0;
  for (const ch of text) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 0x9e3779b9;
}

function nextRandom(state) {
  state.value = (Math.imul(state.value, 1664525) + 1013904223) >>> 0;
  return state.value / 4294967296;
}

/** Widths (in `ch` units) of redaction bars for each line of hidden text. */
export function spoilerRedactionLines(text) {
  const src = String(text ?? "");
  const state = { value: seedFromText(src) };
  return src.split(/\r?\n/).map((line) => {
    const length = [...line].length;
    if (length <= 0) return [];
    const widths = [];
    let remaining = length;
    while (remaining > 0) {
      const cap = Math.min(14, remaining);
      const min = Math.min(3, cap);
      const width = Math.min(cap, min + Math.floor(nextRandom(state) * (cap - min + 1)));
      widths.push(Math.max(1, width));
      remaining -= width;
      if (remaining > 0) remaining -= 1; // approximate the gap between bars
    }
    return widths;
  });
}
