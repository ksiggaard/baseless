// Image blocks: rendered image/crop view, asset sizing/compression, insertion
// helpers, file pickers and OS file-drop placement helpers.
import { parseImageLine, formatImageLine, cropGeometry } from "../image-block.js";
import { compressImageBase64, normalizeImageQuality, DEFAULT_IMAGE_QUALITY } from "../../image-compress.js";
import { base64PayloadFromDataUrl } from "../video-block.js";
import type { ElBuilder } from "./types.js";

interface ImageBlockState {
  selection: any;
  uiPrefs?: Record<string, any>;
}

export interface ImageBlockContext {
  el: ElBuilder;
  state: ImageBlockState;
  api: Record<string, any>;
  attachmentUrl: (rel: string) => string;
  blockEditorData: () => any;
  blocksCommit: () => void;
  canAddImages: () => boolean;
  editorBlocks: () => any[];
  newBlock: (type?: string, text?: string, checked?: boolean, depth?: number) => any;
  openMediaLibraryPicker: (opts: any) => void;
  render: () => void;
  rerenderMain: () => void;
  showToast: (message: string) => void;
  selectBlockForKeyboard: (uid: any) => void;
  openImageAnnotator: (block: any, uid: any) => void;
}

export function createImageBlockFeature(ctx: ImageBlockContext) {
  const {
    el, state, api, attachmentUrl, blockEditorData, blocksCommit, canAddImages, editorBlocks,
    newBlock, openMediaLibraryPicker, render, rerenderMain, showToast, selectBlockForKeyboard, openImageAnnotator,
  } = ctx;
  function assetFileUrl(rel: any) {
    return attachmentUrl(rel);
  }

  /** Render an image block with width + non-destructive crop applied. */
  function renderImageBlock(block: any, uid: any, blocks: any) {
    const info = parseImageLine(block.text || "");
    const wrap = el("div", { class: "image-wrap" });
    if (!info) { wrap.append(el("span", { class: "image-missing" }, "Invalid image")); return wrap; }
    const img = el("img", { src: assetFileUrl(info.path), alt: info.alt || "", draggable: "false", crossorigin: "anonymous" });
    wrap.append(img);
    // Crop is a viewport over the full image: viewport shows the (l..1-r, t..1-b)
    // region of the scaled image, via transform on the inner img.
    const view = el("div", { class: "image-view" }, img);
    wrap.append(view);
    // Crop = viewport showing the (l..1-r, t..1-b) region. Inner img is scaled
    // so the full source fills viewport width / cw; viewport aspect must match
    // the source's own aspect * crop ratios (not cw/ch), so we need natural size.
    const apply = (width: any, crop: any) => {
      const fill = info.fill === "container";
      wrap.classList.toggle("fill", fill);
      if (fill) {
        // Fill mode: width tracks the containing block/column at 100%.
        wrap.style.width = "";
        wrap.style.display = "block";
      } else if (width) {
        wrap.style.width = `${width}px`;
      } else {
        wrap.style.width = "";
      }
      wrap.classList.toggle("sized", !!width && !fill);
      wrap.classList.toggle("cropped", !!crop);
      const lay = () => {
        if (!crop) {
          view.style.aspectRatio = ""; img.style.width = ""; img.style.transform = "";
          return;
        }
        const [l, t, r, b] = crop;
        const cw = 1 - l - r, ch = 1 - t - b;
        if (cw <= 0.01 || ch <= 0.01) return;
        const g = cropGeometry(crop, img.naturalWidth || 0, img.naturalHeight || 0);
        view.style.aspectRatio = g.aspectRatio;
        img.style.width = `${g.imgWidthPct}%`;
        img.style.transform = `translate(${g.translateXPct}%, ${g.translateYPct}%)`;
      };
      if (crop && !(img.naturalWidth && img.naturalHeight) && !img.__onloadHooked) {
        img.__onloadHooked = true;
        img.addEventListener("load", () => apply(info.width, info.crop), { once: true });
      }
      lay();
      return img;
    };
    apply(info.width, info.crop);
    // Keep an explicit width within its container when the window/panel resizes.
    const clampToContainer = () => {
      if (info.fill === "container") return; // CSS keeps it at 100% of the container
      if (info.width) {
        const max = containerWidth();
        if (info.width > max) { info.width = max; wrap.style.width = `${max}px`; }
      }
    };
    const hostEl = () => wrap.closest(".block-row") || wrap.closest(".block-editor");
    const ro = new ResizeObserver(() => {
      if (!wrap.isConnected) { ro.disconnect(); return; }
      clampToContainer();
    });
    if (hostEl()) ro.observe(hostEl());
    const natural = () => img.naturalWidth || 600;
    // Cap = width of the block row the image lives in — which is the column cell
    // inside a column layout, or the editor column otherwise. Measured live so
    // column resizes / panel toggles / window resizes are honoured.
    const containerWidth = () => {
      const host = wrap.closest(".block-row") || wrap.closest(".block-editor");
      const r = host?.getBoundingClientRect();
      if (!r || !r.width) return 720;
      // The wrap has 3px padding on each side.
      return Math.max(40, Math.floor(r.width - 6));
    };
    const clampWidth = (w: any) => Math.round(Math.max(40, Math.min(w, containerWidth())));
    // Snap zone around the image's natural width (px on each side) while dragging.
    const SNAP_PX = 14;
    const snapToNatural = (w: any, nw: any) => (Math.abs(w - nw) <= SNAP_PX ? nw : w);
    const commit = (width: any, crop: any) => {
      block.text = formatImageLine({ alt: info.alt, path: info.path, width: info.width || null, crop: crop ?? info.crop, fill: info.fill || null });
      // keep current effective width as persisted value when resized
      if (width) block.text = formatImageLine({ alt: info.alt, path: info.path, width, crop: crop ?? info.crop, fill: info.fill || null });
      blocksCommit();
    };
    const handle = (side: any) => el("div", {
      class: `image-resize-handle ${side}`,
      title: "Drag to resize (snaps to original size)",
      onmousedown: (ev: any) => {
        ev.preventDefault();
        ev.stopPropagation();
        // Resizing explicitly leaves fill mode.
        if (info.fill === "container") { info.fill = null; wrap.classList.remove("fill"); wrap.style.display = ""; }
        const startW = wrap.getBoundingClientRect().width || natural();
        const startX = ev.clientX;
        const onMove = (mv: any) => {
          let w = clampWidth(startW + (side === "w" ? -(mv.clientX - startX) : mv.clientX - startX));
          // Magnetic snap to the image's natural width (crop width when cropped).
          const nw = natural();
          const nwVisible = info.crop ? Math.max(40, Math.round(nw * (1 - info.crop[0] - info.crop[2]))) : nw;
          w = snapToNatural(w, nwVisible);
          wrap.style.width = `${w}px`;
          wrap.classList.toggle("snap-natural", w === nwVisible);
          info.width = w;
        };
        const onUp = () => {
          document.removeEventListener("mousemove", onMove);
          document.removeEventListener("mouseup", onUp);
          wrap.classList.remove("snap-natural");
          commit(info.width, info.crop);
        };
        document.addEventListener("mousemove", onMove);
        document.addEventListener("mouseup", onUp);
      },
    });
    wrap.append(handle("e"), handle("w"));
    // Toolbar overlay on the selected image: icon buttons — fill-container
    // toggle (stretch icon) and Edit (crop / draw).
    const iconBtn = (title: any, svg: any) => {
      const b = el("button", { class: "image-tool-btn image-icon-btn", title });
      b.innerHTML = svg;
      return b;
    };
    const STRETCH_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.8 8h12.4"/><path d="M4.4 5.4 1.8 8l2.6 2.6"/><path d="M11.6 5.4 14.2 8l-2.6 2.6"/></svg>';
    const EDIT_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.6 3.2 12.8 6.4"/><path d="M3 13l.9-3 6.6-6.6a1.1 1.1 0 0 1 1.6 0l1.5 1.5a1.1 1.1 0 0 1 0 1.6L7 13.1z"/></svg>';
    const fillBtn = iconBtn("Always fill the container width", STRETCH_SVG);
    fillBtn.classList.toggle("active", info.fill === "container");
    fillBtn.onmousedown = (ev: any) => {
      ev.preventDefault(); ev.stopPropagation();
      info.fill = info.fill === "container" ? null : "container";
      fillBtn.classList.toggle("active", info.fill === "container");
      if (info.fill === "container") { info.width = null; }
      apply(info.width, info.crop);
      commit(info.width, info.crop);
    };
    const editBtn = iconBtn("Edit image (crop and draw)", EDIT_SVG);
    editBtn.onmousedown = (ev: any) => { ev.preventDefault(); ev.stopPropagation(); openImageAnnotator(block, uid); };
    const tools = el("div", { class: "image-tools" }, fillBtn, editBtn);
    wrap.append(tools);
    wrap.onmousedown = (ev: any) => {
      if (ev.target.closest(".image-resize-handle, .image-tools")) return;
      ev.preventDefault();
      ev.stopPropagation();
      document.querySelectorAll(".image-wrap.selected").forEach((w: any) => w.classList.remove("selected"));
      wrap.classList.add("selected");
      // Selecting the image also selects its block row so Delete/Backspace removes it.
      selectBlockForKeyboard(uid);
    };
    return wrap;
  }
  /** Read a File as base64 (no data: prefix) and resolve its natural size. */
  function fileToBase64NoPrefix(file: any) {
    return new Promise((resolve: any, reject: any) => {
      const fr = new FileReader();
      fr.onload = () => {
        resolve(base64PayloadFromDataUrl(fr.result));
      };
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(file);
    });
  }

  function imageSizeFromBase64(base64: any) {
    return new Promise((resolve: any) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve(null);
      img.src = `data:image/*;base64,${base64}`;
    });
  }

  /** Compress/resize an image for workspace storage using the current setting. */
  async function compressImageForStorage(name: any, base64: any, mime: any = "") {
    return compressImageBase64({
      name: name || "image.png",
      base64,
      mime: mime || "",
      quality: normalizeImageQuality(state.uiPrefs?.imageQuality ?? DEFAULT_IMAGE_QUALITY),
    });
  }

  /**
   * Insert an image block, storing the asset. `placement` is either:
   *   - a uid (number|string): insert after that block
   *   - { beforeIndex: n }: insert at index n (before the current block at n)
   *   - null/undefined: append at the end
   * Captures the page identity before awaiting so a selection change while a
   * picker or asset store is in flight cannot land the image in another page.
   */
  /** Insert an image block reusing a file already in the central media library. */
  function insertImageBlockFromPath(afterUid: any, path: any, alt: any = "image") {
    const blocks = editorBlocks();
    if (!blocks) return false;
    const nb = newBlock("image", formatImageLine({ alt: alt || "image", path } as any));
    nb.__uid = blockEditorData().__uid.next++;
    const idx = blocks.findIndex((b: any) => String(b.__uid) === String(afterUid));
    if (idx >= 0) blocks.splice(idx + 1, 0, nb);
    else blocks.push(nb);
    blocksCommit();
    rerenderMain();
    return true;
  }

  function openImageChooserForBlock(afterUid: any) {
    if (!canAddImages()) { showToast("Images are disabled in this workspace"); return; }
    const pageId = state.selection.kind === "page" ? state.selection.id : null;
    if (!pageId) return;
    openMediaLibraryPicker({ kind: "image", title: "Choose image", onPick: (path: any, item: any) => {
      if (state.selection.kind !== "page" || state.selection.id !== pageId) return;
      insertImageBlockFromPath(afterUid, path, item?.name || "image");
    } });
  }

  async function insertImageFromBase64({ name, base64, mime = "" }: any, placement: any = null) {
    if (!canAddImages()) { showToast("Images are disabled in this workspace"); return; }
    const pageId = state.selection.kind === "page" ? state.selection.id : null;
    if (!pageId) return;
    const processed = await compressImageForStorage(name || "image.png", base64, mime);
    const size = processed.width && processed.height ? { width: processed.width, height: processed.height } : await imageSizeFromBase64(processed.base64);
    if (!size) { showToast("Couldn't read that image"); return; }
    const r = await api.request("store_asset", { filename: processed.name || "image.png", data_base64: processed.base64 });
    if (!r.ok) { showToast(`Couldn't store image: ${r.error}`); return; }
    if (state.selection.kind !== "page" || state.selection.id !== pageId) return; // page changed mid-insert
    const blocks = editorBlocks();
    const nb = newBlock("image", formatImageLine({ alt: name || "image", path: r.result.path } as any));
    nb.__uid = blockEditorData().__uid.next++;
    if (placement && typeof placement === "object" && "beforeIndex" in (placement as any)) {
    const pAny = placement as any;
      const at = Math.max(0, Math.min(blocks.length, pAny.beforeIndex));
      blocks.splice(at, 0, nb);
    } else if (placement != null) {
      const idx = blocks.findIndex((b: any) => String(b.__uid) === String(placement));
      if (idx >= 0) blocks.splice(idx + 1, 0, nb);
      else blocks.push(nb);
    } else {
      blocks.push(nb);
    }
    blocksCommit();
    rerenderMain();
  }

  async function insertImageFromFile(file: any, placement: any = null) {
    if (!file || !String(file.type || "").startsWith("image/")) {
      showToast("Only images can be inserted here yet");
      return;
    }
    try {
      const base64 = await fileToBase64NoPrefix(file);
      await insertImageFromBase64({ name: file.name || "image.png", base64, mime: file.type || "" }, placement);
    } catch (err: any) {
      showToast(`Couldn't insert image: ${err?.message || err}`);
    }
  }

  async function pickImageForBlock(afterUid: any) {
    if (typeof api.pickImage !== "function") { showToast("Image picker is unavailable"); return; }
    const pageId = state.selection.kind === "page" ? state.selection.id : null;
    const pick = await api.pickImage();
    if (!pick) return;
    if (pick.error) { showToast(`Couldn't open image: ${pick.error}`); return; }
    if (state.selection.kind !== "page" || state.selection.id !== pageId) return;
    await insertImageFromBase64(pick, afterUid);
  }

  // OS file drop on the block editor: insert at the nearest block gap.
  let editorFileDropLine = null;
  function blockDropIndexAtY(y: any) {
    const rows = [...document.querySelectorAll(".block-editor .block-row[data-block-uid]")];
    const blocks = editorBlocks();
    for (const row of rows as any[]) {
      const r = row.getBoundingClientRect();
      if (!r.height) continue;
      if (y < r.top + r.height / 2) {
        const idx = blocks.findIndex((b: any) => String(b.__uid) === String(row.dataset.blockUid));
        return idx >= 0 ? idx : blocks.length;
      }
    }
    return blocks.length;
  }
  function editorHasFiles(ev: any) {
    return [...(ev.dataTransfer?.types || [])].includes("Files");
  }
  return {
    renderImageBlock, assetFileUrl, fileToBase64NoPrefix, imageSizeFromBase64, compressImageForStorage,
    insertImageBlockFromPath, openImageChooserForBlock, insertImageFromBase64, insertImageFromFile,
    pickImageForBlock, blockDropIndexAtY, editorHasFiles,
  };
}
