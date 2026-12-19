// Pure state machine for Ctrl/Cmd+A in the block editor:
//   first press (non-empty block) → "selectText" (highlights the block's text)
//   second press right after (same block, within window) → "selectBlocks"
//   empty block → "selectBlocks" straight away.
export function nextCtrlAStep(prev, uid, now, hasText, windowMs = 1500) {
  const second = !!prev && prev.uid === uid && now - prev.time < windowMs;
  if (!second && hasText) return { step: "selectText", state: { uid, time: now } };
  return { step: "selectBlocks", state: null };
}
