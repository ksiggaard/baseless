// Searchable keyboard-shortcut reference (rendered by the Keyboard shortcuts
// overlay from the Super tool menu). Pure data so node:test can check labels.
import { formatShortcut } from "./workspace-ui.js";

export function keyboardShortcutGroups({ platform = process.platform, aiEnabled = true } = {}) {
  const shortcut = (keys) => formatShortcut(keys, platform);
  const groups = [
    {
      name: "Navigation",
      items: [
        { keys: shortcut("N"), label: "New page or database", keywords: ["create", "page", "database"] },
        { keys: shortcut("P"), label: "Search pages & databases", keywords: ["find", "fuzzy", "go to"] },
        { keys: shortcut("Shift+P"), label: "Super tool menu", keywords: ["power", "palette", "theme", "tools"] },
        { keys: shortcut("W"), label: "Close tab", keywords: ["tab", "window"] },
        { keys: shortcut(","), label: "Open Settings", keywords: ["preferences", "config"] },
        { keys: shortcut("Shift+B"), label: "Cycle sidebar: expanded → compact → hidden", keywords: ["sidebar", "rail", "hide"] },
        { keys: shortcut("Shift+1…5"), label: "Open a recent page/database (compact sidebar)", keywords: ["recent", "sidebar", "jump"] },
        { keys: shortcut("Shift+U / L / S"), label: "Git push / pull / sync", keywords: ["git", "remote", "upload", "download"] },
      ],
    },
    {
      name: "Editing",
      items: [
        { keys: "/", label: "Insert a block (text, heading, image, link…)", keywords: ["slash", "block", "insert", "command"] },
        { keys: "Enter", label: "New line / new block", keywords: ["return", "paragraph", "list"] },
        { keys: "Shift+Enter", label: "New line inside a block (no new block)", keywords: ["soft break", "line"] },
        { keys: "Tab / Shift+Tab", label: "Indent / outdent list item or code selection", keywords: ["list", "indent", "outdent"] },
        { keys: "ArrowUp / ArrowDown", label: "Move between blocks; select tables, images and inline databases", keywords: ["caret", "navigate"] },
        { keys: "Backspace / Delete", label: "Delete selected block, empty line, table, image or inline database", keywords: ["remove", "block", "list"] },
        { keys: "Esc", label: "Clear block selection / select a table block", keywords: ["escape", "cancel", "selection"] },
        { keys: shortcut("A") + " twice", label: "Select the current block, then all blocks", keywords: ["select all"] },
        { keys: shortcut("C / X / V"), label: "Copy / cut / paste blocks", keywords: ["clipboard", "duplicate"] },
        { keys: shortcut("B / I / U"), label: "Bold / italic / underline selected text", keywords: ["format", "text", "style"] },
        { keys: shortcut("Shift+X"), label: "Strikethrough selected text", keywords: ["format", "text", "style", "strike"] },
        { keys: shortcut("Shift+H"), label: "Highlight selected text", keywords: ["format", "text", "style", "highlight"] },
        { keys: shortcut("Shift+C"), label: "Open text color palette for selected text", keywords: ["format", "text", "style", "color", "colour"] },
        { keys: shortcut("Shift+E"), label: "Clear formatting from selected text", keywords: ["format", "text", "style", "clear", "remove"] },
        { keys: shortcut("Z"), label: "Undo page edit", keywords: ["back", "history"] },
        { keys: shortcut("Shift+Z"), label: "Redo page edit", keywords: ["forward", "history"] },
      ],
    },
    {
      name: "Tables & databases",
      items: [
        { keys: "Tab / Shift+Tab", label: "Move to the next / previous table cell", keywords: ["table", "cell", "database"] },
        { keys: "Arrow keys", label: "Move between cells / reorder board cards when dragging", keywords: ["table", "cells", "board"] },
        { keys: "Esc", label: "Leave cell editing and select the whole table block", keywords: ["table", "select", "delete"] },
      ],
    },
    {
      name: "View",
      items: [
        { keys: shortcut("="), label: "Zoom in", keywords: ["bigger", "magnify"] },
        { keys: shortcut("-"), label: "Zoom out", keywords: ["smaller", "shrink"] },
        { keys: shortcut("0"), label: "Reset zoom to 100%", keywords: ["default", "zoom"] },
      ],
    },
  ];
  if (aiEnabled) {
    groups.splice(1, 0, {
      name: "Assistant",
      items: [
        { keys: shortcut("Shift+A"), label: "Open or close the assistant", keywords: ["ai", "chat", "panel"] },
        { keys: shortcut("Shift+N"), label: "New assistant chat", keywords: ["ai", "chat", "new"] },
      ],
    });
  }
  return groups;
}

export function filterKeyboardShortcuts(groups, query) {
  const tokens = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = Array.isArray(groups) ? groups : [];
  if (!tokens.length) return list.map((g) => ({ ...g, items: g.items.slice() }));
  const out = [];
  for (const g of list) {
    const items = (g.items || []).filter((it) => {
      const hay = [it.keys, it.label, ...(it.keywords || [])].join(" ").toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
    if (items.length) out.push({ ...g, items });
  }
  return out;
}
