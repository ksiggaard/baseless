// Inline formatting toolbar, highlight/color palettes, selection formatting and shortcuts.
import { formatShortcut } from "../workspace-ui.js";
import { inlineFormatAction } from "../inline-format-shortcuts.js";
import type { ElBuilder } from "./types.js";

export interface FormatBarContext {
  el: ElBuilder;
  state: any;
  platform: string;
  blocksCommit: (...args: any[]) => any;
  createElement: (...args: any[]) => any;
  domToMarkdown: (...args: any[]) => any;
  editorBlocks: (...args: any[]) => any;
  getHighlightColors: () => string[];
  inlineTokenSignature: (...args: any[]) => any;
  inlineTokensFor: (...args: any[]) => any;
  isMultiBlockSelection: (...args: any[]) => any;
  selectEditableOffsets: (...args: any[]) => any;
  selectionOffsetsInEditable: (...args: any[]) => any;
  setActiveBlock: (...args: any[]) => any;
  applyFormatToMultiBlockSelection: (...args: any[]) => any;
}

export function createFormatBarFeature(ctx: FormatBarContext) {
  const {
    el, state, platform, blocksCommit, createElement, domToMarkdown, editorBlocks,
    getHighlightColors, inlineTokenSignature, inlineTokensFor, isMultiBlockSelection,
    selectEditableOffsets, selectionOffsetsInEditable, setActiveBlock,
    applyFormatToMultiBlockSelection,
  } = ctx;
  let fmtBar: any = null; // { editable, blockUid }
  let fmtLinkInput = false;
  let fmtSavedRange: any = null; // the selection range while the link URL input is focused

  function editableFromSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    // A selection spanning several blocks isn't a single editable: the inline
    // format toolbar doesn't apply there (it works per textual range).
    if (isMultiBlockSelection()) return null;
    const n = sel.anchorNode;
    const el: any = n && (n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement);
    const editable = el?.closest?.('[contenteditable="true"]');
    if (!editable) return null;
    // Not in code/raw blocks (they are plain text) — formatting doesn't apply there.
    const row = editable.closest(".block-row");
    if (!row || row.classList.contains("block-code") || row.classList.contains("block-raw") || row.classList.contains("block-divider")) return null;
    return editable;
  }

  function hideFormatBar() {
    fmtBar = null;
    fmtLinkInput = false;
    fmtSavedRange = null;
    document.querySelector(".fmt-bar")?.remove();
  }

  function showFormatBar(editable: any) {
    const row = editable.closest(".block-row");
    const uid = row?.dataset.blockUid;
    const sel = window.getSelection();
    const rect = sel && sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
    if (!rect || (rect.width === 0 && rect.height === 0)) { hideFormatBar(); return; }
    fmtBar = { editable, blockUid: uid };
    renderFormatBar(rect);
  }

  function renderFormatBar(rect: any) {
    document.querySelector(".fmt-bar")?.remove();
    if (!fmtBar) return;
    const bar = el("div", { class: "fmt-bar" });
    const B = (label: any, title: any, onClick: any, extra: any) =>
      el("button", {
        class: `fmt-btn${extra ? " " + extra : ""}`,
        title,
        onmousedown: (e: any) => { e.preventDefault(); onClick(); },
      }, label);

    const hlSplit = el("div", { class: "fmt-split" },
      B(el("span", { class: "mi", "aria-hidden": "true" }, "ink_highlighter"), `Highlight (${state.theme.highlightColor}) (${formatShortcut("Shift+H", platform)})`, () => applyInlineFormat("highlight", state.theme.highlightColor), "fmt-hl"),
      B("▾", "Choose highlight color", () => toggleHighlightPalette(bar, "highlight"), "fmt-hl-more"),
    );
    bar.append(
      B("B", `Bold (${formatShortcut("B", platform)})`, () => applyInlineFormat("bold"), "fmt-bold"),
      B("I", `Italic (${formatShortcut("I", platform)})`, () => applyInlineFormat("italic"), "fmt-italic"),
      B("U", `Underline (${formatShortcut("U", platform)})`, () => applyInlineFormat("underline"), "fmt-underline"),
      B("S", `Strikethrough (${formatShortcut("Shift+X", platform)})`, () => applyInlineFormat("strike"), "fmt-strike"),
      B("</>", "Code", () => applyInlineFormat("code"), "fmt-code"),
      B(el("span", { class: "mi", "aria-hidden": "true" }, "link"), "Link", () => {
        const s = window.getSelection();
        fmtSavedRange = s && s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
        fmtLinkInput = true;
        renderFormatBar(rect);
      }, "fmt-link"),
      hlSplit,
      B(el("span", { class: "mi", "aria-hidden": "true" }, "format_color_text"), `Text color (${formatShortcut("Shift+C", platform)})`, () => toggleHighlightPalette(bar, "color"), "fmt-color"),
      B("✕", `Clear formatting (${formatShortcut("Shift+E", platform)})`, () => applyInlineFormat("clear"), "fmt-clear"),
    );
    if (fmtLinkInput) {
      const input = el("input", { class: "fmt-link-input", type: "text", placeholder: "https://…" });
      input.addEventListener("keydown", (e: any) => {
        if (e.key === "Enter") { e.preventDefault(); const url = input.value.trim(); if (url) applyInlineFormat("link", url); }
        if (e.key === "Escape") { fmtLinkInput = false; hideFormatBar(); }
      });
      bar.append(input);
      requestAnimationFrame(() => input.focus());
    }
    document.body.append(bar);
    requestAnimationFrame(() => {
      const r = bar.getBoundingClientRect();
      let left = rect.left + rect.width / 2 - r.width / 2;
      left = Math.max(8, Math.min(window.innerWidth - r.width - 8, left));
      let top = rect.top - r.height - 8;
      if (top < 8) top = rect.bottom + 8;
      bar.style.left = `${Math.round(left)}px`;
      bar.style.top = `${Math.round(top)}px`;
    });
  }

  let activePalette: any = null; // { mode: "highlight"|"color", bar }

  function toggleHighlightPalette(bar: any, mode: any = "highlight") {
    if (activePalette && activePalette.mode === mode) {
      bar.querySelector(".hl-palette")?.remove();
      activePalette = null;
      return;
    }
    bar.querySelector(".hl-palette")?.remove();
    activePalette = { mode, bar };
    const pal = el("div", { class: `hl-palette pale-${mode}` });
    pal.append(
      el("button", {
        class: "hl-default",
        title: mode === "color" ? "Default text color" : "No highlight (default)",
        onmousedown: (e: any) => {
          e.preventDefault();
          applyInlineFormat(mode, "");
          pal.remove();
          activePalette = null;
        },
      }, "Default"),
    );
    for (const color of getHighlightColors()) {
      pal.append(
        el("button", {
          class: `hl-swatch ${mode === "color" ? `fg-swatch fg-${color}` : `hl-${color}`}${mode === "highlight" && color === state.theme.highlightColor ? " default-hl" : ""}`,
          title: color === state.theme.highlightColor && mode === "highlight" ? `${color} (default)` : color,
          "data-color": color,
          onmousedown: (e: any) => {
            e.preventDefault();
            applyInlineFormat(mode, color);
            pal.remove();
            activePalette = null;
          },
        }, mode === "color" ? "A" : ""),
      );
    }
    bar.append(pal);
  }

  /** Re-derive the block's markdown from the (mutated) editable and schedule a save. */
  function commitEditable(editable: any) {
    const row = editable.closest(".block-row");
    const uid = row?.dataset.blockUid;
    const block = editorBlocks().find((b: any) => String(b.__uid) === String(uid));
    if (!block) return;
    const md = domToMarkdown(editable);
    editable.__raw = md;
    editable.__inlineSig = inlineTokenSignature(inlineTokensFor(md));
    block.text = md;
    blocksCommit();
    setActiveBlock(block.__uid);
  }

  function selectionInside(editable: any) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!editable.contains(range.commonAncestorContainer)) return null;
    return range;
  }

  function restoreSelection(range: any) {
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(range);
  }

  const INLINE_FORMAT_TAGS = "strong,em,u,s,strike,del,code,mark,a,b,i,span[data-color],span[style]";

  /** Strip inline formatting wrappers inside a cloned/extracted DOM fragment. */
  function unwrapInlineFormatting(root: any) {
    for (const node of [...root.querySelectorAll(INLINE_FORMAT_TAGS)]) {
      const parent = node.parentNode;
      if (!parent) continue;
      while (node.firstChild) parent.insertBefore(node.firstChild, node);
      node.remove();
    }
  }

  /** Split any formatting ancestors around an inserted node so it is plain text. */
  function liftOutOfFormatting(node: any, editable: any) {
    while (node.parentNode && node.parentNode !== editable && node.parentNode.matches?.(INLINE_FORMAT_TAGS)) {
      const parent = node.parentNode;
      const grand = parent.parentNode;
      if (!grand) break;
      const after = parent.cloneNode(false);
      let hasAfter = false;
      while (node.nextSibling) { after.appendChild(node.nextSibling); hasAfter = true; }
      if (hasAfter) grand.insertBefore(after, parent.nextSibling);
      grand.insertBefore(node, parent.nextSibling);
      if (!parent.firstChild) parent.remove();
    }
  }

  function applyInlineFormat(kind: any, value: any = "") {
    // While the link URL input was focused, the document selection was lost:
    // restore the range captured when the Link button was pressed.
    if (kind === "link" && fmtSavedRange) {
      const sel0 = window.getSelection();
      if (sel0) { sel0.removeAllRanges(); sel0.addRange(fmtSavedRange); }
    }
    // A selection spanning several blocks is formatted fragment-by-block.
    if (isMultiBlockSelection()) {
      applyFormatToMultiBlockSelection(kind, value);
      return;
    }
    const editable = fmtBar?.editable;
    if (!editable || !editable.isConnected) { hideFormatBar(); return; }
    const range = selectionInside(editable);
    if (!range) { hideFormatBar(); return; }
    const sel = window.getSelection();
    if (kind === "clear") {
      // Extract only the selected range, strip every inline wrapper from that
      // fragment, then lift the plain text out of any enclosing formatting
      // wrappers so partial selections inside bold/link/mark become plain too.
      const frag = range.extractContents();
      unwrapInlineFormatting(frag);
      const inserted = [...frag.childNodes];
      range.insertNode(frag);
      for (const node of inserted) liftOutOfFormatting(node, editable);
      const first = inserted[0], last = inserted[inserted.length - 1];
      if (first && last && first.parentNode) {
        const r = document.createRange();
        r.setStartBefore(first);
        r.setEndAfter(last);
        if (sel) { sel.removeAllRanges(); sel.addRange(r); }
      }
      commitEditable(editable);
      rerenderFormatBar();
      return;
    }
    if (kind === "bold" || kind === "italic" || kind === "underline" || kind === "strike") {
      const selOff = selectionOffsetsInEditable(editable);
      (document as any).execCommand("styleWithCSS", false, false);
      const cmdMap: any = { bold: "bold", italic: "italic", underline: "underline", strike: "strikeThrough" };
      const cmd = cmdMap[kind];
      (document as any).execCommand(cmd, false, null);
      if (selOff) selectEditableOffsets(editable, selOff.start, selOff.end);
      commitEditable(editable);
      rerenderFormatBar();
      return;
    }
    if (kind === "code" || kind === "highlight" || kind === "link" || kind === "color") {
      // If the selection is already inside a mark / color span, recolor it or
      // unwrap it when returning to the default appearance.
      if (kind === "highlight" || kind === "color") {
        const selector = kind === "highlight" ? "mark" : "span[data-color]";
        const n = range.commonAncestorContainer;
        const pe = n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement;
        const existing = (pe as any)?.closest?.(selector);
        if (!value) {
          const targets = [...editable.querySelectorAll(selector)].filter((node: any) => range.intersectsNode(node));
          if (targets.length) {
            for (const node of targets) {
              const parent = node.parentNode;
              if (!parent) continue;
              const frag = document.createDocumentFragment();
              while (node.firstChild) frag.appendChild(node.firstChild);
              node.replaceWith(frag);
            }
            commitEditable(editable);
            rerenderFormatBar();
            return;
          }
          return;
        }
        if (existing && editable.contains(existing)) {
          existing.setAttribute("data-color", value);
          existing.className = `${kind === "highlight" ? "hl" : "fg"}-${value}`;
          commitEditable(editable);
          rerenderFormatBar();
          return;
        }
      }
      const tag = kind === "code" ? "CODE" : kind === "highlight" ? "MARK" : kind === "color" ? "SPAN" : "A";
      const wrapper = document.createElement(tag);
      if (kind === "highlight") { wrapper.setAttribute("data-color", value); wrapper.className = `hl-${value}`; }
      if (kind === "color") { wrapper.setAttribute("data-color", value); wrapper.className = `fg-${value}`; }
      if (kind === "link") { wrapper.setAttribute("href", value); wrapper.setAttribute("target", "_blank"); }
      const frag = range.extractContents();
      wrapper.appendChild(frag);
      range.insertNode(wrapper);
      const r = document.createRange();
      r.selectNodeContents(wrapper);
      if (sel) { sel.removeAllRanges(); sel.addRange(r); }
      // If the link input had focus, give focus back to the block so selection
      // changes are observed normally again (and don't re-mount the input).
      if (kind === "link") fmtLinkInput = false;
      if ((document.activeElement as any)?.closest?.(".fmt-bar")) (document.activeElement as any).blur();
      commitEditable(editable);
      rerenderFormatBar();
      return;
    }
  }

  function rerenderFormatBar() {
    if (!fmtBar) return;
    const sel = window.getSelection();
    const rect = sel && sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
    if (!rect) { hideFormatBar(); return; }
    renderFormatBar(rect);
  }

  /** Ensure the selection formatting toolbar exists for the active selection. */
  function ensureFormatBarForSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    if (isMultiBlockSelection()) {
      if (!fmtBar || !fmtBar.multi || !document.querySelector(".fmt-bar")) {
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        if (!rect || (rect.width === 0 && rect.height === 0)) return null;
        fmtBar = { multi: true };
        renderFormatBar(rect);
      }
      return fmtBar;
    }
    const editable = editableFromSelection();
    if (!editable) return null;
    if (!fmtBar || fmtBar.editable !== editable || !document.querySelector(".fmt-bar")) showFormatBar(editable);
    return fmtBar;
  }

  /** Apply an inline-formatting keyboard shortcut to the selected page text. */
  function handleInlineFormatShortcut(e: any) {
    const action = inlineFormatAction(e);
    if (!action) return false;
    const ae = document.activeElement;
    if (ae?.matches?.("input, textarea, select")) return false;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
    const multi = isMultiBlockSelection();
    const editable = multi ? null : editableFromSelection();
    if (!multi && !editable) return false;
    e.preventDefault();
    e.stopPropagation();
    if (action === "color") {
      const barInfo = ensureFormatBarForSelection();
      const bar = document.querySelector(".fmt-bar");
      if (barInfo && bar) {
        if (activePalette && activePalette.mode === "color") {
          bar.querySelector(".hl-palette")?.remove();
          activePalette = null;
        } else {
          toggleHighlightPalette(bar, "color");
        }
      }
      return true;
    }
    if (editable) ensureFormatBarForSelection();
    const kind = action === "highlight" ? "highlight" : action;
    const value = action === "highlight" ? (state.theme.highlightColor || "yellow") : undefined;
    applyInlineFormat(kind, value);
    return true;
  }

  document.addEventListener("selectionchange", () => {
    // Clicking inside our own toolbar must not dismiss it.
    if (document.activeElement?.closest?.(".fmt-bar")) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      if (fmtBar) hideFormatBar();
      return;
    }
    // Multi-block selection: the same toolbar works, applied per block.
    if (isMultiBlockSelection()) {
      if (fmtBar && fmtBar.multi) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) { hideFormatBar(); return; }
      fmtBar = { multi: true };
      renderFormatBar(rect);
      return;
    }
    const editable = editableFromSelection();
    if (!editable) { hideFormatBar(); return; }
    if (fmtBar && fmtBar.editable === editable) return; // already shown for this block
    showFormatBar(editable);
  });

  return {
    editableFromSelection, hideFormatBar, showFormatBar, renderFormatBar,
    toggleHighlightPalette, commitEditable, selectionInside, restoreSelection,
    unwrapInlineFormatting, liftOutOfFormatting, applyInlineFormat, rerenderFormatBar,
    ensureFormatBarForSelection, handleInlineFormatShortcut,
  };
}
