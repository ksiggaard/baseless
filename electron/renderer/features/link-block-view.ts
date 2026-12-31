// Link block rendering, URL preview metadata, image URL download and the
// paste/style chooser popover.
import { parseLinkLine, formatLinkLine, youtubeId, parseYouTubeTime, formatYouTubeTime, youtubeRangeFromUrl, youtubeEmbedSrc } from "../link-block.js";
import { formatImageLine } from "../image-block.js";
import type { ElBuilder } from "./types.js";

export interface LinkBlockContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  attachmentUrl: (...args: any[]) => any;
  blockEditorData: (...args: any[]) => any;
  blocksCommit: (...args: any[]) => any;
  canAddImages: (...args: any[]) => any;
  compressImageForStorage: (...args: any[]) => any;
  editorBlocks: (...args: any[]) => any;
  focusBlock: (...args: any[]) => any;
  newBlock: (...args: any[]) => any;
  rerenderMain: (...args: any[]) => any;
  showToast: (...args: any[]) => any;
}

export function createLinkBlockFeature(ctx: LinkBlockContext) {
  const {
    el, state, api, attachmentUrl, blockEditorData, blocksCommit, canAddImages,
    compressImageForStorage, editorBlocks, focusBlock, newBlock, rerenderMain, showToast,
  } = ctx;
  let linkChooser: any = null;
  let linkClipPopover: any = null;

  function closeLinkChooser() {
    linkChooser?.pop?.remove();
    linkChooser = null;
  }

  function closeLinkClipPopover() {
    linkClipPopover?.remove?.();
    linkClipPopover = null;
  }

  /** Resolve link metadata from the main process (or a failed/empty meta). */
  async function fetchLinkMeta(url: any) {
    const empty = { title: "", description: "", site: "", image: "" };
    if (typeof api.linkPreview !== "function") return { ok: false, url, meta: empty };
    try {
      const r = await api.linkPreview(url);
      if (!r || !r.ok) return { ok: false, url, meta: empty };
      let image = "";
      if (r.imageBase64) {
        const processed = await compressImageForStorage(r.imageName || "link-preview.png", r.imageBase64, "");
        const st = await api.request("store_asset", { filename: processed.name || "link-preview.webp", data_base64: processed.base64 });
        if (st.ok) image = st.result.path;
      }
      const vid = youtubeId(r.url || url) || "";
      const range = youtubeRangeFromUrl(r.url || url);
      return { ok: true, url: r.url || url, isImage: !!r.isImage, meta: { title: r.title || "", description: r.description || "", site: r.site || "", image, videoId: vid, start: range.start != null ? String(range.start) : "", end: range.end != null ? String(range.end) : "" } };
    } catch {
      return { ok: false, url, meta: empty, isImage: false };
    }
  }

  /** Download an image URL and replace `block` with an image block pointing at the local asset. */
  async function insertImageFromUrlBlock(block: any, url: any) {
    if (!canAddImages()) { showToast("Images are disabled in this workspace"); return; }
    if (typeof api.downloadImage !== "function") { showToast("Image download unavailable"); return; }
    showToast("Downloading image…");
    const r = await api.downloadImage(url);
    if (!r || !r.ok) { showToast(`Couldn't download image: ${r?.error || "unknown error"}`); return; }
    const processed = await compressImageForStorage(r.name || "image.png", r.base64, r.contentType || "");
    const st = await api.request("store_asset", { filename: processed.name || "image.webp", data_base64: processed.base64 });
    if (!st.ok) { showToast(`Couldn't store image: ${st.error}`); return; }
    const blocks = editorBlocks();
    const at = blocks.indexOf(block);
    if (at < 0) return;
    const nb = newBlock("image", (formatImageLine as any)({ alt: r.name || "image", path: st.result.path }));
    nb.__uid = blockEditorData().__uid.next++;
    blocks.splice(at, 1, nb);
    const after = newBlock("paragraph", "");
    after.__uid = blockEditorData().__uid.next++;
    if (!(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) blocks.splice(at + 1, 0, after);
    blocksCommit();
    rerenderMain();
    focusBlock(after.__uid, "end");
  }

  /** Replace `block` with a link block in the given style. */
  function applyLinkBlock(block: any, style: any, url: any, meta: any) {
    if (style === "embed") {
      const vid = (meta && meta.videoId) || youtubeId(url);
      if (vid) {
        const range = youtubeRangeFromUrl(url);
        meta = {
          ...meta,
          videoId: vid,
          start: meta?.start || (range.start != null ? String(range.start) : ""),
          end: meta?.end || (range.end != null ? String(range.end) : ""),
        };
      }
    }
    block.type = "link";
    block.text = formatLinkLine({ style, url, meta });
    const blocks = editorBlocks();
    const at = blocks.indexOf(block);
    if (at >= 0 && !(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) {
      const after = newBlock("paragraph", "");
      after.__uid = blockEditorData().__uid.next++;
      blocks.splice(at + 1, 0, after);
      blocksCommit(); rerenderMain();
      focusBlock(after.__uid, "end");
    } else {
      blocksCommit(); rerenderMain();
    }
  }

  /**
   * Popover asking how to embed a link (Card / URL / Title). Used when pasting
   * a URL and when converting an existing link block to another style.
   */
  function openLinkChooser(anchorEl: any, { url, meta, previewPromise, onPick, onCancel }: any) {
    closeLinkChooser();
    const r = anchorEl?.getBoundingClientRect?.() || { left: 120, bottom: 120, right: 160, top: 100 };
    const pop = el("div", { class: "link-chooser" });
    const status = el("div", { class: "link-chooser-status" }, previewPromise ? "Fetching link preview…" : "");
    const opts = el("div", { class: "link-chooser-opts" });
    const choice = (style: any, label: any, desc: any) => {
      const b = el("button", { class: "link-chooser-opt", "data-style": style, onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); closeLinkChooser(); onPick(style); } },
        el("span", { class: "link-chooser-label" }, label),
        el("span", { class: "link-chooser-desc" }, desc));
      return b;
    };
    opts.append(
      choice("card", "Card", "Preview card with title, description and image"),
      choice("url", "URL", "The raw URL as a clickable link"),
      choice("title", "Title", "The page title as a clickable link"),
    );
    // Image option: appears when the URL points at an image (extension hint, or
    // the preview fetch reports an image content-type).
    const looksImage = /\.(png|jpe?g|gif|webp|svg|avif|bmp)(\?|#|$)/i.test(url);
    let imageBtn: any = null;
    const addImageOption = () => {
      if (imageBtn) return;
      imageBtn = choice("image", "Image", "Download the image and embed it in the note");
      opts.append(imageBtn);
      const pr2 = pop.getBoundingClientRect();
      if (parseFloat(pop.style.top) + pr2.height > window.innerHeight - 8) {
        pop.style.top = `${Math.max(8, window.innerHeight - pr2.height - 8)}px`;
      }
    };
    if (looksImage && canAddImages()) addImageOption();
    const ytId = youtubeId(url);
    if (ytId) {
      const playerBtn = choice("embed", "Player", "Embed a YouTube video player");
      opts.prepend(playerBtn);
    }
    pop.append(el("div", { class: "link-chooser-head" }, "Embed link"), el("div", { class: "link-chooser-url" }, url), status, opts);
    document.body.append(pop);
    // Position under the anchor, clamped to the viewport.
    const pr = pop.getBoundingClientRect();
    let left = r.left, top = r.bottom + 6;
    if (left + pr.width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - pr.width - 8);
    if (top + pr.height > window.innerHeight - 8) top = Math.max(8, r.top - pr.height - 6);
    pop.style.left = `${Math.round(left)}px`; pop.style.top = `${Math.round(top)}px`;
    // Disable card while metadata isn't ready.
    const cardBtn = opts.querySelector('[data-style="card"]');
    if (previewPromise) {
      cardBtn.disabled = true;
      previewPromise.then((res: any) => {
        if (!linkChooser || linkChooser.pop !== pop) return;
        if (res.isImage && canAddImages()) addImageOption();
        status.textContent = res.ok
          ? (res.isImage ? "This link is an image" : (res.meta.title || res.meta.site || "Preview ready"))
          : "Couldn't fetch preview — card will use the URL";
        cardBtn.disabled = false;
      });
    }
    const onDown = (e: any) => {
      if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
      if (e.target.closest?.(".link-chooser")) return;
      closeLinkChooser();
      onCancel?.();
    };
    setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
    linkChooser = { pop, url, meta, onCancel };
  }

  function openYouTubeClipPopover(block: any, info: any, anchorEl: any) {
    closeLinkClipPopover();
    const meta = info.meta || {};
    const pop = el("div", { class: "link-clip-popover" });
    const startInput = el("input", {
      class: "form-input link-clip-input", type: "text", placeholder: "0:00", autocomplete: "off", spellcheck: "false",
      value: meta.start ? (formatYouTubeTime(meta.start) || meta.start) : "", "aria-label": "Video start time",
    });
    const endInput = el("input", {
      class: "form-input link-clip-input", type: "text", placeholder: "End of video", autocomplete: "off", spellcheck: "false",
      value: meta.end ? (formatYouTubeTime(meta.end) || meta.end) : "", "aria-label": "Video end time",
    });
    const error = el("div", { class: "link-clip-error", role: "alert" });
    const apply = () => {
      const rawStart = startInput.value.trim();
      const rawEnd = endInput.value.trim();
      const start = rawStart ? parseYouTubeTime(rawStart) : null;
      const end = rawEnd ? parseYouTubeTime(rawEnd) : null;
      if (rawStart && start == null) { error.textContent = "Start time must be seconds (90) or m:ss (1:30)."; return; }
      if (rawEnd && end == null) { error.textContent = "End time must be seconds (90) or m:ss (1:30)."; return; }
      if (start != null && end != null && end <= start) { error.textContent = "End time must be after the start time."; return; }
      block.text = formatLinkLine({ style: "embed", url: info.url, meta: { ...meta, start: start == null ? "" : String(start), end: end == null ? "" : String(end) } });
      closeLinkClipPopover();
      blocksCommit();
      rerenderMain();
    };
    const clear = () => {
      block.text = formatLinkLine({ style: "embed", url: info.url, meta: { ...meta, start: "", end: "" } });
      closeLinkClipPopover();
      blocksCommit();
      rerenderMain();
    };
    pop.append(
      el("div", { class: "link-clip-head" }, "Video start / end"),
      el("label", { class: "link-clip-field" }, el("span", {}, "Start"), startInput),
      el("label", { class: "link-clip-field" }, el("span", {}, "End"), endInput),
      el("div", { class: "link-clip-hint" }, "Seconds or m:ss. Leave blank to play from the start / to the end."),
      error,
      el("div", { class: "link-clip-actions" },
        el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); closeLinkClipPopover(); } }, "Cancel"),
        el("button", { class: "small-btn link-clip-clear", type: "button", onmousedown: (e: any) => { e.preventDefault(); clear(); } }, "Clear"),
        el("button", { class: "small-btn primary link-clip-apply", type: "button", onmousedown: (e: any) => { e.preventDefault(); apply(); } }, "Apply"),
      ),
    );
    document.body.append(pop);
    const r = anchorEl?.getBoundingClientRect?.() || { left: 120, bottom: 120 };
    const pr = pop.getBoundingClientRect();
    let left = r.left, top = r.bottom + 6;
    if (left + pr.width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - pr.width - 8);
    if (top + pr.height > window.innerHeight - 8) top = Math.max(8, r.top - pr.height - 6);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    const onDown = (e: any) => {
      if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
      if (e.target.closest?.(".link-clip-popover")) return;
      closeLinkClipPopover();
    };
    setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
    linkClipPopover = pop;
    startInput.focus();
  }

  function openLinkStyleChooser(block: any, anchorEl: any) {
    const info = parseLinkLine(block.text || "");
    if (!info) return;
    openLinkChooser(anchorEl, {
      url: info.url, meta: info.meta,
      onPick: (style: any) => {
        if (style === "image") insertImageFromUrlBlock(block, info.url);
        else applyLinkBlock(block, style, info.url, info.meta);
      },
    });
  }

  /** Render the block for a link line (card / url / title). */
  function renderLinkBlock(block: any) {
    const info = parseLinkLine(block.text || "");
    if (!info) { const wrap = el("div", { class: "link-block" }); wrap.append(el("span", { class: "image-missing" }, "Invalid link")); return wrap; }
    const open = (ev: any) => { ev.preventDefault(); ev.stopPropagation(); api.openExternal(info.url); };
    const { url, meta } = info;
  const style: any = info.style;
    const label = meta.title || url;
    let content;
    if (style === "embed") {
      const vid = meta.videoId || youtubeId(url);
      if (vid) {
        const origin = state.embedOrigin || "";
        const src = youtubeEmbedSrc(origin, vid, { url, meta });
        const fill = meta.fill === "container";
        const hasClip = !!(meta.start || meta.end);
        const clipLabel = [meta.start ? formatYouTubeTime(meta.start) : "0:00", meta.end ? formatYouTubeTime(meta.end) : "end"].filter(Boolean).join("–");
        const fillBtn = el("button", {
          class: `image-tool-btn image-icon-btn image-tools-inline${fill ? " active" : ""}`, type: "button",
          title: "Always fill the container width",
          onmousedown: (ev: any) => {
            ev.preventDefault(); ev.stopPropagation();
            const next = { ...meta, fill: fill ? "" : "container" };
            block.text = formatLinkLine({ style: "embed", url, meta: next });
            blocksCommit();
            rerenderMain();
          },
        });
        fillBtn.innerHTML = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.8 8h12.4"/><path d="M4.4 5.4 1.8 8l2.6 2.6"/><path d="M11.6 5.4 14.2 8l-2.6 2.6"/></svg>';
        const clipBtn = el("button", {
          class: `image-tool-btn image-icon-btn image-tools-inline link-clip-btn${hasClip ? " active" : ""}`, type: "button",
          title: hasClip ? `Video clip: ${clipLabel}` : "Set video start and end",
          "aria-label": "Set video start and end",
          onmousedown: (ev: any) => {
            ev.preventDefault(); ev.stopPropagation();
            openYouTubeClipPopover(block, info, ev.currentTarget);
          },
        }, "✂");
        content = el("div", { class: `link-block link-embed${fill ? " fill" : ""}` },
          el("iframe", {
            class: "link-embed-frame",
            src,
            allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen",
            allowfullscreen: "true", frameborder: "0", loading: "lazy",
            title: meta.title || "YouTube video",
          }),
          el("div", { class: "link-embed-tools" }, clipBtn, fillBtn),
        );
      } else {
        content = el("div", { class: "link-block link-url" }, el("a", { href: url, onmousedown: open, title: url }, url));
      }
    } else if (style === "url") {
      content = el("div", { class: "link-block link-url" }, el("a", { href: url, onmousedown: open, title: url }, url));
    } else if (style === "title") {
      content = el("div", { class: "link-block link-title" }, el("a", { href: url, onmousedown: open, title: url }, label));
    } else {
      const img = meta.image ? el("img", { class: "link-card-img", src: attachmentUrl(meta.image), alt: "" }) : null;
      content = el("div", { class: "link-block link-card", onmousedown: open, title: url },
        el("div", { class: "link-card-body" },
          el("div", { class: "link-card-title" }, meta.title || url),
          meta.description ? el("div", { class: "link-card-desc" }, meta.description) : null,
          el("div", { class: "link-card-site" }, meta.site || (() => { try { return new URL(url).hostname; } catch { return ""; } })()),
        ),
        img,
      );
    }
    const styleBtn = el("button", { class: "link-style-btn", title: "Change link style", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openLinkStyleChooser(block, e.currentTarget); } }, "⇄");
    content.append(styleBtn);
    return content;
  }
  return {
    closeLinkChooser, fetchLinkMeta, insertImageFromUrlBlock, applyLinkBlock,
    openLinkChooser, openLinkStyleChooser, renderLinkBlock,
  };
}
