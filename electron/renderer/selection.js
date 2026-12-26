// Pure state machine for Ctrl/Cmd+A in the block editor:
//   first press (non-empty block) → "selectText" (highlights the block's text)
//   second press right after (same block, within window) → "selectBlocks"
//   empty block → "selectBlocks" straight away.
export function nextCtrlAStep(prev, uid, now, hasText, windowMs = 1500) {
  const second = !!prev && prev.uid === uid && now - prev.time < windowMs;
  if (!second && hasText) return { step: "selectText", state: { uid, time: now } };
  return { step: "selectBlocks", state: null };
}

/**
 * Next row selection for a marquee drag.
 * mode "replace" selects only hits; "add" unions hits into base;
 * "invert" toggles each hit against base (symmetric difference).
 */
export function nextMarqueeSelection(base, hits, mode = "replace") {
  const out = new Set(mode === "replace" ? [] : (base || []));
  for (const id of hits || []) {
    if (mode === "invert") {
      if (out.has(id)) out.delete(id);
      else out.add(id);
    } else {
      out.add(id);
    }
  }
  return out;
}
