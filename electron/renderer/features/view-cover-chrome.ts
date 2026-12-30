// View chrome and cover controls: top bar/chrome rendering, breadcrumbs,
// private badges, cover gradients/upload/URL/reposition and element menu.
import { breadcrumbChain } from "../view-chrome.js";
import { formatShortcut, isElementPrivate } from "../workspace-ui.js";
import { canStoreFile } from "../content-settings.js";
import { rowPropertyEntries } from "../properties-model.js";
import type { ElBuilder, IconRenderer } from "./types.js";

export interface ViewCoverChromeContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  platform: string;
  showToast: (message: string) => void;
  render: () => void;
  rerenderMain: () => void;
  currentReadonly: () => boolean;
  contentSettings: () => any;
  favoriteStarButton: (kind: string, id: string, favorite: boolean) => any;
  compressImageForStorage: (...args: any[]) => any;
  fileToBase64NoPrefix: (...args: any[]) => any;
  openElement: (...args: any[]) => any;
  openIconPicker: (...args: any[]) => any;
  openMediaLibraryPicker: (...args: any[]) => any;
  refresh: (...args: any[]) => any;
  renderIconEl: IconRenderer;
  renderPageMenu: (...args: any[]) => any;
  renderProperties: (...args: any[]) => any;
  closePageMenu: (...args: any[]) => any;
}

export function createViewCoverChromeFeature(ctx: ViewCoverChromeContext) {
  const {
    el, state, api, platform, showToast, render, rerenderMain, currentReadonly, contentSettings,
    favoriteStarButton, compressImageForStorage, fileToBase64NoPrefix, openElement, openIconPicker,
    openMediaLibraryPicker, refresh, renderIconEl, renderPageMenu, renderProperties, closePageMenu,
  } = ctx;
  const COVER_GRADIENTS = [
    ["sunset", "linear-gradient(135deg, #ff5f6d 0%, #ffc371 100%)"],
    ["ocean", "linear-gradient(135deg, #2193b0 0%, #6dd5ed 100%)"],
    ["forest", "linear-gradient(135deg, #134e5e 0%, #71b280 100%)"],
    ["dusk", "linear-gradient(135deg, #2b5876 0%, #4e4376 100%)"],
    ["peach", "linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)"],
    ["lavender", "linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)"],
    ["ember", "linear-gradient(135deg, #f12711 0%, #f5af19 100%)"],
    ["mint", "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)"],
    ["midnight", "linear-gradient(135deg, #141e30 0%, #243b55 100%)"],
    ["candy", "linear-gradient(135deg, #ff9a9e 0%, #fad0c4 100%)"],
  ];
  const COVER_GRADIENT_PREFIX = "gradient:";

  /** Resolve a cover value: "gradient:<name>" → CSS gradient; else an asset URL. */
  function coverKind(cover: any) {
    return typeof cover === "string" && cover.startsWith(COVER_GRADIENT_PREFIX) ? "gradient" : "image";
  }
  function coverGradient(cover: any) {
    const name = cover.slice(COVER_GRADIENT_PREFIX.length);
    return (COVER_GRADIENTS.find(([n]: any) => n === name) || COVER_GRADIENTS[0])?.[1] || "";
  }

  /** Persist a cover image for a page/database (null clears). */
  async function setViewCover(kind: any, id: any, cover: any, coverPos: any = undefined) {
    if (cover && !contentSettings().allow_cover_images) { showToast("Cover images are disabled in this workspace"); return; }
    const args: any = { kind, id, cover };
    if (coverPos !== undefined) args.pos = coverPos;
    const r = await api.request("set_cover", args);
    if (!r.ok) { showToast(`Couldn't save cover: ${r.error}`); return; }
    if (state.selection.kind === kind && state.selection.id === id && state.selection.data) {
      if (kind === "page") {
        const props = { ...(state.selection.data.properties || {}) };
        if (cover) props.cover = cover; else { delete props.cover; delete props.cover_pos; }
        if (coverPos !== undefined) { if (coverPos) props.cover_pos = coverPos; else delete props.cover_pos; }
        state.selection.data.properties = props;
      } else {
        state.selection.data.cover = cover;
        if (coverPos !== undefined) state.selection.data.cover_pos = coverPos || null;
      }
    }
    await refresh();
    closePageMenu();
    rerenderMain();
  }

  /** Current cover vertical offset (0..100 %, 50 = centred) for an element. */
  function coverPosOf(kind: any, data: any) {
    const v = kind === "page" ? data?.properties?.cover_pos : data?.cover_pos;
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 50;
  }

  /** Let the user drag the cover image vertically to reposition it (object-position). */
  function startCoverReposition(ev: any, kind: any, id: any, data: any, img: any) {
    if (!img || !img.tagName) return;
    ev.preventDefault();
    ev.stopPropagation();
    const startY = ev.clientY;
    const startPos = coverPosOf(kind, data);
    const box = img.parentElement?.getBoundingClientRect();
    const h = box?.height || 180;
    let pos = startPos;
    const apply = () => {
      img.style.objectPosition = `50% ${pos}%`;
    };
    document.body.classList.add("repositioning-cover");
    const onMove = (mv: any) => {
      const dy = mv.clientY - startY;
      // Moving the image up (negative dy) reveals more of its bottom → higher %.
      pos = Math.max(0, Math.min(100, Math.round(startPos - (dy / h) * 100)));
      apply();
    };
    const onUp = async () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.classList.remove("repositioning-cover");
      if (pos !== startPos) await setViewCover(kind, id, kind === "page" ? data.properties?.cover : data.cover, pos);
      else rerenderMain();
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    // Starting a drag from inside the banner shouldn't open the reposition mode
    // when the user clicked the action buttons.
    if (ev.target.closest?.(".view-cover-actions")) return;
  }

  /**
   * Parse a pasted/dropped/typed value into an image source.
   * Returns { kind: "url", url } | { kind: "data", base64, name } | { kind: "gradient", value } | null.
   */
  function parseCoverInput(text: any) {
    const t = String(text || "").trim();
    if (!t) return null;
    if (t.startsWith(COVER_GRADIENT_PREFIX)) return { kind: "gradient", value: t };
    const m = /^data:image\/([a-z0-9.+-]+);base64,(.+)$/i.exec(t);
    if (m) { const ext = m[1] || "png"; const data = m[2] || ""; return { kind: "data", name: `cover.${ext === "jpeg" ? "jpg" : ext}`, base64: data, mime: `image/${ext.toLowerCase()}` }; }
    if (/^https?:\/\//i.test(t)) return { kind: "url", url: t };
    return null;
  }

  /** Store a base64 image as an asset and set it as the cover. */
  async function setCoverFromBase64(kind: any, id: any, name: any, base64: any, mime: any = "") {
    const policy = contentSettings();
    if (!policy.allow_cover_images || !canStoreFile(policy, "images")) {
      showToast("Cover images are disabled in this workspace");
      return false;
    }
    const processed = await compressImageForStorage(name || "cover.png", base64, mime);
    const res = await api.request("store_asset", { filename: processed.name || "cover.webp", data_base64: processed.base64 });
    if (!res.ok) { showToast(`Couldn't store cover: ${res.error}`); return false; }
    await setViewCover(kind, id, res.result.path);
    return true;
  }

  /** Download a remote image URL, store it, and set it as the cover. */
  async function setCoverFromUrl(kind: any, id: any, url: any) {
    const policy = contentSettings();
    if (!policy.allow_cover_images || !canStoreFile(policy, "images")) {
      showToast("Cover images are disabled in this workspace");
      return false;
    }
    if (typeof api.downloadImage !== "function") { showToast("Image download unavailable"); return false; }
    showToast("Downloading image…");
    const r = await api.downloadImage(url);
    if (!r || !r.ok) { showToast(`Couldn't download image: ${r?.error || "unknown error"}`); return false; }
    return setCoverFromBase64(kind, id, r.name || "cover.png", r.base64, r.contentType || "");
  }

  /** Handle a dropped or pasted File/image for the cover popover. */
  async function handleCoverFile(kind: any, id: any, file: any) {
    if (!file || !String(file.type || "").startsWith("image/")) { showToast("Only image files are supported"); return; }
    try {
      const b64 = await fileToBase64NoPrefix(file);
      await setCoverFromBase64(kind, id, file.name || "cover.png", b64, file.type || "");
    } catch (err: any) {
      showToast(`Couldn't read image: ${err?.message || err}`);
    }
  }

  /**
   * Cover popover: tabs for Upload (file picker / drag-drop / paste), Link (URL),
   * and Gradient swatches. Opened from "+ Add cover" / "Change cover".
   */
  function openCoverPopover(anchor: any, kind: any, id: any, current: any, initialTab: any = "upload") {
    if (!contentSettings().allow_cover_images) { showToast("Cover images are disabled in this workspace"); return; }
    document.querySelector(".cover-picker")?.remove();
    const r = anchor.getBoundingClientRect();
    const pop = el("div", { class: "gradient-picker cover-picker", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 6)}px` });
    let tab = initialTab;

    // --- Upload tab: drop zone + choose file button (click / drag / paste) ---
    const dropZone = el("div", { class: "cover-dropzone", tabindex: "0" },
      el("div", { class: "cover-dropzone-icon mi" }, "image"),
      el("div", { class: "cover-dropzone-title" }, "Click to upload, drop an image here, or paste"),
      el("div", { class: "cover-dropzone-hint" }, `PNG, JPG, GIF, WebP, SVG · ${formatShortcut("V", platform)} pastes from the clipboard`),
    );
    const coverMediaBtn = el("button", { class: "small-btn cover-media-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); }, onclick: (e: any) => {
      e.preventDefault(); e.stopPropagation();
      close();
      openMediaLibraryPicker({ kind: "image", title: "Choose cover image", onPick: async (path: any) => { await setViewCover(kind, id, path); } });
    } }, "Choose from Media library…");
    const coverUploadBody = el("div", { class: "cover-upload-body" }, dropZone, coverMediaBtn);
    const chooseFile = async () => {
      if (typeof api.pickImage !== "function") { showToast("Image picker is unavailable"); return; }
      const pick = await api.pickImage();
      if (!pick || pick.error) { if (pick?.error) showToast(`Couldn't open image: ${pick.error}`); return; }
      if (!pick.base64) return;
      close();
      await setCoverFromBase64(kind, id, pick.name || "cover.png", pick.base64);
    };
    dropZone.addEventListener("click", chooseFile);
    dropZone.addEventListener("keydown", (e: any) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); chooseFile(); } });
    dropZone.addEventListener("dragover", (e: any) => { e.preventDefault(); e.stopPropagation(); dropZone.classList.add("drag-over"); });
    dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
    dropZone.addEventListener("drop", async (e: any) => {
      e.preventDefault(); e.stopPropagation();
      dropZone.classList.remove("drag-over");
      const files = [...(e.dataTransfer?.files || [])].filter((f: any) => String(f.type || "").startsWith("image/"));
      const text = e.dataTransfer?.getData?.("text/uri-list") || e.dataTransfer?.getData?.("text/plain") || "";
      if (files[0]) { close(); await handleCoverFile(kind, id, files[0]); return; }
      const parsed = parseCoverInput(text);
      if (parsed?.kind === "data") { close(); await setCoverFromBase64(kind, id, parsed.name, parsed.base64, parsed.mime || ""); return; }
      if (parsed?.kind === "url") { close(); await setCoverFromUrl(kind, id, parsed.url); return; }
    });

    // --- Link tab: URL input ---
    const urlInput = el("input", { class: "form-input cover-url-input", type: "url", placeholder: "https://example.com/image.jpg", spellcheck: "false", autocomplete: "off" });
    const urlWarning = el("div", { class: "form-warning", role: "alert" });
    const urlApply = el("button", { class: "small-btn primary", onclick: async () => {
      const parsed = parseCoverInput(urlInput.value);
      if (!parsed) return;
      if (parsed.kind === "data") { close(); await setCoverFromBase64(kind, id, parsed.name, parsed.base64, parsed.mime || ""); return; }
      if (parsed.kind === "gradient") { close(); await setViewCover(kind, id, parsed.value, 50); return; }
      close();
      await setCoverFromUrl(kind, id, parsed.url);
    } }, "Use image");
    const validateUrl = () => {
      const v = urlInput.value.trim();
      const ok = v === "" || !!parseCoverInput(v);
      urlWarning.textContent = ok ? "" : "Enter an http(s) image URL (or paste an image / data URL).";
      urlInput.classList.toggle("invalid", !ok);
      urlApply.toggleAttribute("disabled", !ok || v === "");
    };
    urlInput.addEventListener("input", validateUrl);
    urlInput.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); if (!urlApply.disabled) urlApply.click(); } });
    urlInput.addEventListener("paste", async (e: any) => {
      const files = [...(e.clipboardData?.files || [])].filter((f: any) => String(f.type || "").startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      close();
      await handleCoverFile(kind, id, files[0]);
    });

    // --- Gradient tab ---
    const grid = el("div", { class: "gradient-grid" });
    for (const [name, bg] of COVER_GRADIENTS) {
      const value = COVER_GRADIENT_PREFIX + name;
      grid.append(el("button", {
        class: `gradient-swatch${current === value ? " active" : ""}`,
        title: name,
        style: `background: ${bg}`,
        onmousedown: async (e: any) => { e.preventDefault(); e.stopPropagation(); close(); await setViewCover(kind, id, value, 50); },
      }));
    }

    const tabs = [
      { key: "upload", label: "Upload" },
      { key: "link", label: "Link" },
      { key: "gradient", label: "Gradient" },
    ];
    const tabBar = el("div", { class: "cover-tabs" });
    const body = el("div", { class: "cover-tab-body" });
    const draw = () => {
      tabBar.replaceChildren(...tabs.map((t: any) => el("button", {
        class: `cover-tab${tab === t.key ? " active" : ""}`,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (tab === t.key) return; tab = t.key; draw(); },
      }, t.label)));
      if (tab === "upload") body.replaceChildren(coverUploadBody);
      else if (tab === "link") body.replaceChildren(urlInput, urlWarning, el("div", { class: "form-actions" }, urlApply));
      else body.replaceChildren(grid, el("div", { class: "gradient-picker-hint" }, "Click a gradient to set the cover"));
      validateUrl();
    };

    // Paste anywhere in the popover (unless typing a URL with text content).
    const onPaste = async (e: any) => {
      const files = [...(e.clipboardData?.files || [])].filter((f: any) => String(f.type || "").startsWith("image/"));
      if (files.length) { e.preventDefault(); e.stopPropagation(); close(); await handleCoverFile(kind, id, files[0]); return; }
      if (tab === "upload" && e.target !== urlInput) {
        const txt = e.clipboardData?.getData?.("text/plain") || "";
        const parsed = parseCoverInput(txt);
        if (parsed) {
          e.preventDefault(); e.stopPropagation(); close();
          if (parsed.kind === "data") await setCoverFromBase64(kind, id, parsed.name, parsed.base64, parsed.mime || "");
          else if (parsed.kind === "url") await setCoverFromUrl(kind, id, parsed.url);
          else await setViewCover(kind, id, parsed.value, 50);
        }
      }
    };
    pop.addEventListener("paste", onPaste);
    pop.addEventListener("keydown", (e: any) => { if (e.key === "Escape") { e.preventDefault(); close(); } });

    pop.append(el("div", { class: "gradient-picker-head" }, "Cover"), tabBar, body);
    draw();
    document.body.append(pop);
    requestAnimationFrame(() => {
      const pr = pop.getBoundingClientRect();
      if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
      if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 6)}px`;
      (tab === "link" ? urlInput : dropZone).focus?.();
    });
    // Close on outside click (deferred so the opening mousedown doesn't close it).
    const onDown = (e: any) => {
      if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
      if (e.target.closest?.(".cover-picker")) return;
      close();
      document.removeEventListener("mousedown", onDown, true);
    };
    setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
    function close() {
      pop.remove();
      document.removeEventListener("mousedown", onDown, true);
    }
  }


  /** Page/database "…" menu anchored at a button. */
  function openElementMenu(ev: any, kind: any, id: any) {
    ev.preventDefault();
    ev.stopPropagation();
    const r = ev.currentTarget?.getBoundingClientRect?.() || { right: ev.clientX, bottom: ev.clientY };
    if (state.pageMenu) {
      const same = state.pageMenu.kind === kind && state.pageMenu.id === id;
      closePageMenu();
      if (same) return;
    }
    state.pageMenu = { kind, id, x: Math.round(r.right - 200), y: Math.round(r.bottom + 4) };
    renderPageMenu();
  }

  /** Breadcrumbs for the current element: grandparent › parent › current, each with icon. */
  function renderBreadcrumbs(sel: any, currentTitle: any) {
    // Prefer the server-provided ancestor chain (`page` / `table` responses
    // include `ancestors`, root-first): it walks through databases, row pages
    // (hidden from the sidebar) and pages nested under them. Fall back to the
    // sidebar element list for anything else.
    const current = sel.kind === "page" ? { kind: "page", id: sel.id, title: sel.data?.title || currentTitle || "" } : { kind: sel.kind, id: sel.id, title: sel.data?.name || currentTitle || "" };
    const ancestors = Array.isArray(sel.data?.ancestors)
      ? sel.data.ancestors.map((a: any) => ({ kind: a.kind || "page", id: a.id, title: a.title || "", icon: a.icon, icon_image: a.icon_image, icon_color: a.icon_color }))
      : null;
    let chain = ancestors
      ? [...ancestors.filter((a: any) => a.id !== sel.id), current]
      : breadcrumbChain(state.elements, sel.kind, sel.id);
    if (!ancestors && sel.kind === "page" && sel.data) {
      const parentId = sel.data.row?.table_id || sel.data.properties?.parent;
      if (parentId && !chain.some((c: any) => c.id === parentId)) {
        const parentEl = state.elements.find((e: any) => e.id === parentId);
        chain = [{ kind: parentEl?.kind || "database", id: parentId, title: parentEl?.title || "" }, ...chain];
      }
    }
    const crumbs: any[] = [];
    chain.forEach((c: any, i: any) => {
      const last = i === chain.length - 1;
      if (i > 0) crumbs.push(el("span", { class: "crumb-sep" }, "›"));
      const elInfo = state.elements.find((e: any) => e.id === c.id);
      const iconEl = renderIconEl(elInfo?.icon ?? c.icon, elInfo?.icon_image ?? c.icon_image, { className: "crumb-icon", color: elInfo?.icon_color ?? c.icon_color });
      const label = last ? (currentTitle || c.title || "Untitled") : (c.title || "Untitled");
      if (last) {
        crumbs.push(el("span", { class: "crumb crumb-current", title: label },
          iconEl ? el("span", { class: "crumb-ic" }, iconEl) : null,
          el("span", { class: "crumb-text" }, label)));
      } else {
        crumbs.push(el("button", { class: "crumb", title: c.title || c.id, onclick: () => openElement(c.kind, c.id) },
          iconEl ? el("span", { class: "crumb-ic" }, iconEl) : null,
          el("span", { class: "crumb-text" }, label)));
      }
    });
    return el("nav", { class: "breadcrumbs", "aria-label": "Breadcrumbs" }, ...crumbs);
  }

  /** Badge shown next to a private page/database title. */
  function renderPrivateBadge(data: any) {
    if (!isElementPrivate(data)) return null;
    const inherited = data.private_local === false;
    return el("span", {
      class: "private-badge",
      title: inherited ? "Private (inherited from parent) — hidden from AI and MCP" : "Private — hidden from AI and MCP",
    }, el("span", { class: "mi" }, "visibility_off"), inherited ? "Private · inherited" : "Private");
  }

  /**
   * Top bar for page/database views. Lives in the app frame (outside `.main`),
   * full width, its own background, so it reads as chrome describing the page.
   */
  function renderViewTopbar(sel: any, opts: any) {
    const { kind, id, data } = opts;
    const isPage = kind === "page";
    const favorite = isPage ? !!data?.properties?.favorite : !!data?.favorite;
    const moreBtn = el("button", {
      class: "small-btn page-more-btn",
      title: `${isPage ? "Page" : "Database"} options`,
      onmousedown: (e: any) => openElementMenu(e, kind, id),
    }, "⋯");
    return el("div", { class: "view-topbar" },
      el("div", { class: "view-topbar-left" }, renderBreadcrumbs(sel, opts.title)),
      el("div", { class: "view-topbar-right" },
        favoriteStarButton(kind, id, favorite),
        moreBtn,
      ),
    );
  }

  /**
   * Shared chrome for page and database views:
   *   top bar (breadcrumbs | favorite + ⋯)
   *   optional cover image
   *   optional icon (overlaps cover bottom when cover exists)
   *   collapsible properties section (hidden when no user-defined props)
   *   content
   */
  function renderViewChrome(sel: any, opts: any) {
    const { kind, data } = opts;
    const isPage = kind === "page";
    const cover = isPage ? data.properties?.cover : data.cover;
    const icon = isPage ? data.properties?.icon : data.icon;
    const iconImage = isPage ? data.properties?.icon_image : data.icon_image;
    const iconColor = isPage ? data.properties?.icon_color : data.icon_color;
    const iconEl = renderIconEl(icon, iconImage, { className: "page-icon", color: iconColor });

    const ro = currentReadonly();

    // Icon row always in normal flow; overlaps the cover's bottom edge when a
    // cover is present (negative margin; both scroll with the page content).
    const iconBtn = el("button", {
      class: `icon-btn${iconEl ? " has-icon" : ""}`,
      title: iconEl ? "Change icon" : "Add icon",
      onmousedown: (e: any) => { e.preventDefault(); openIconPicker(kind, opts.id, e.currentTarget); },
    }, iconEl || "＋ Add icon");
    // Without a cover banner, offer "+ Add cover" (+ "+ Add icon") inline above
    // the title.
    let addCoverBtn = null;
    if (!opts.hasCover && !ro && contentSettings().allow_cover_images) {
      addCoverBtn = el("button", {
        class: "view-cover-add view-cover-add-inline",
        title: "Add cover image",
        onmousedown: (e: any) => { e.preventDefault(); openCoverPopover(e.currentTarget, kind, opts.id, null); },
      }, "＋ Add cover");
    }
    const iconRow = el("div", { class: `view-icon-row${opts.hasCover ? " over-cover" : ""}${addCoverBtn && !iconEl ? " no-cover-empty" : ""}` },
      iconBtn,
      addCoverBtn,
    );

    // Title belongs to the content (not the breadcrumbs).
    const titleEl = opts.titleNode || null;

    // Typed properties belong to database row pages (ADR-0010) and template
    // pages (ADR-0034): a row page's properties are the database's columns with
    // the row's cell values; a template page's properties are the same columns
    // with the template's preset values. Plain pages have no editable property list.
    let propsEl = null;
    const templateFor = isPage && data.properties && typeof data.properties.template_for === "string" ? data.properties.template_for : "";
    const rowEntries = isPage && data.row ? rowPropertyEntries(data.row_properties)
      : templateFor ? rowPropertyEntries(data.template_properties) : null;
    if (rowEntries && rowEntries.length > 0) {
      const propsTableId = data.row ? data.row.table_id : (data.template?.table_id || templateFor);
      propsEl = el("div", { class: "view-props open view-props-rowpage" },
        el("div", { class: "view-props-body" }, renderProperties(data.properties, opts.id, ro, {
          entries: rowEntries, rowMode: true, templateMode: !!templateFor, tableId: propsTableId,
          pageLayout: data.page_layout || null,
        })),
      );
    }

    return el("div", { class: `view-chrome${opts.fullWidth ? " full" : ""}` },
      iconRow, titleEl, propsEl, opts.content,
    );
  }
  return {
    coverKind, coverGradient, setViewCover, coverPosOf, startCoverReposition, parseCoverInput, setCoverFromBase64,
    setCoverFromUrl, handleCoverFile, openCoverPopover, openElementMenu, renderBreadcrumbs,
    renderPrivateBadge, renderViewTopbar, renderViewChrome,
  };
}
