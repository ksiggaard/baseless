// Pure keyboard-shortcut mapping for inline text formatting in page blocks.
// Shared by the renderer and node:test.

export const INLINE_FORMAT_SHORTCUTS = [
  { kind: "bold", keys: "B", label: "Bold" },
  { kind: "italic", keys: "I", label: "Italic" },
  { kind: "underline", keys: "U", label: "Underline" },
  { kind: "strike", keys: "Shift+X", label: "Strikethrough" },
  { kind: "highlight", keys: "Shift+H", label: "Highlight" },
  { kind: "color", keys: "Shift+C", label: "Text color" },
  { kind: "clear", keys: "Shift+E", label: "Clear formatting" },
];

/** Map a keydown event to an inline formatting action, or null. Requires the
 *  platform primary modifier (Ctrl/Cmd) and no Alt; Shift only where listed. */
export function inlineFormatAction(e) {
  if (!e || !(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const key = String(e.key || "").toLowerCase();
  const shift = e.shiftKey === true;
  if (!shift && key === "b") return "bold";
  if (!shift && key === "i") return "italic";
  if (!shift && key === "u") return "underline";
  if (shift && key === "x") return "strike";
  if (shift && key === "h") return "highlight";
  if (shift && key === "c") return "color";
  if (shift && key === "e") return "clear";
  return null;
}
