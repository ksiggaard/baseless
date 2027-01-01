// Slides pages: slide splitting/grouping, canvas rendering, preview panel,
// slide settings popover, presenter/second-screen bridge and full player.
import { isSlidesPageData, splitSlides, slideIndexForBlock, groupSlideBlocks, slideLayoutFor, splitSlideSteps, slideSettingsFor, slideNotesFor, slideOutlineTitle, mergeSlideSettings, serializeSlideSettings, isSlideSettingsBlock, slideBlockRange, resolveSlideTransition, normalizeSlideTransition, DEFAULT_SLIDE_TRANSITION, SLIDE_LAYOUT_INFO, SLIDE_TRANSITIONS } from "../slides-model.js";
import { isQuizPageData } from "../quiz-model.js";
import { chooseSlideSettingsPlacement } from "../slide-popover-model.js";
import { SLIDE_SYNTAX_HELP, SLIDE_SYNTAX_EXAMPLE } from "../slide-help-model.js";
import { parseDrawingBlock, normalizeDrawingRef, drawingRefKey } from "../drawing-model.js";
import { renderDrawingSvg } from "../drawing-svg.js";
import { DRAWING_DEFAULT_VIEW } from "../drawing-view.js";
import { parseTable, cellText } from "../table-block.js";
import { parseInlineConfig, serializeInlineConfig } from "../inline-database.js";
import { parseLinkLine, youtubeId, youtubeEmbedSrc } from "../link-block.js";
import { parseButtonConfig } from "../button-model.js";
import { parseImageLine } from "../image-block.js";
import { parseAudioLine } from "../audio-block.js";
import { parseVideoLine } from "../video-block.js";
import { GENERAL_SCHEMES, SYSTEM_THEME_ID, resolveSlideshowTheme } from "../themes.js";
import type { ElBuilder, IconRenderer } from "./types.js";

export interface SlidesPagesContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  assetFileUrl: (rel: string) => string;
  attachmentUrl: (rel: string) => string;
  blockEditorData: () => any;
  blocksCommit: () => void;
  currentReadonly: () => boolean;
  drawingHighlightPalette: () => any;
  drawingLinkResolver: () => any;
  editorBlocks: () => any[];
  ensureInlineScope: (key: string, pageId: string, config: any) => any;
  highlightCode: (text: string, lang: string) => string;
  inlineKeyFor: (pageId: string, inlineId: string) => string;
  loadDrawingRef: (ref: any) => Promise<any>;
  loadInlineTable: (key: string) => Promise<any>;
  newBlock: (type?: string, text?: string, checked?: boolean, depth?: number) => any;
  openMediaLibraryPicker: (opts: any) => void;
  openQuizPlayer?: (pageData: any, blocks: any[], opts?: any) => Promise<void> | void;
  refresh: () => Promise<any>;
  renderEditableTable: (key: string, data: any) => any;
  renderGraphPreview: (host: any, block: any, zoomLabel?: any) => void;
  renderIconEl: IconRenderer;
  renderInlineHtml: (text: string) => string;
  rerenderMain: () => void;
  savePageProperties: (pageId: string, overrides: any) => Promise<any>;
  scheduleMathRender: (host: any, text: string, immediate?: boolean) => void;
  showToast: (message: string) => void;
  tableViewState: (key: string) => any;
  bumpForceReadonly: (delta: number) => void;
}

export function createSlidesPagesFeature(ctx: SlidesPagesContext) {
  const {
    el, state, api, assetFileUrl, attachmentUrl, blockEditorData, blocksCommit, currentReadonly,
    drawingHighlightPalette, drawingLinkResolver, editorBlocks, ensureInlineScope, highlightCode,
    inlineKeyFor, loadDrawingRef, loadInlineTable, newBlock, openMediaLibraryPicker, openQuizPlayer, refresh,
    renderEditableTable, renderGraphPreview, renderIconEl, renderInlineHtml, rerenderMain,
    savePageProperties, scheduleMathRender, showToast, tableViewState, bumpForceReadonly,
  } = ctx;
  let slidesPlayerCleanup: any = null;
  let slidesPlayerRefresh: any = null;
  let slidesPresenterActive = false;
  let slidesNotesDirty = false; // speaker notes edited from presenter while a presentation is open
  let activeSlidesPlayer: any = null; // bridge used by presenter-window commands
  let activeQuizFromSlide: { overlay: any; close: () => void; quizFromSlide?: boolean } | null = null; // quiz opened from a slide presentation

  /** Re-render slides after an embedded drawing reference finishes loading. */
  function refreshSlideDrawingViews() {
    const sel = state.selection;
    if (sel && sel.kind === "page" && isSlidesPageData(sel.data)) updateSlidesPreview();
    if (typeof slidesPlayerRefresh === "function") slidesPlayerRefresh();
  }

  /** Re-render slides after an inline database view finishes loading. */
  function refreshSlideInlineViews() {
    const sel = state.selection;
    if (sel && sel.kind === "page" && isSlidesPageData(sel.data)) updateSlidesPreview();
    if (typeof slidesPlayerRefresh === "function") slidesPlayerRefresh();
  }

  /** Resolve a slide's linked quiz pages from `[[Page title]]` page-link blocks. */
  function linkedQuizzes(slideBlocks: any) {
    const targets: any[] = [];
    const seen = new Set<string>();
    for (const b of Array.isArray(slideBlocks) ? slideBlocks : []) {
      if (!b || b.type !== "pagelink") continue;
      const m = /^\[\[([^\]]+)\]\]$/.exec(String(b.text || "").trim());
      const id = m ? m[1] : "";
      if (!id || seen.has(id)) continue;
      const el = (state.elements || []).find((x: any) => x.id === id);
      if (!el) continue;
      const props = el.properties || el.data?.properties || {};
      const pageType = String(el.page_type || props.page_type || "").trim();
      if (el.kind === "page" && pageType === "quiz") {
        seen.add(id);
        targets.push({ id, title: el.title || el.data?.title || "Quiz" });
      }
    }
    return targets;
  }

  function slideInlineNode(tag: any, text: any, cls: any) {
    const node = el(tag, { class: cls || null });
    node.innerHTML = renderInlineHtml(text || "");
    return node;
  }

  function renderSlideListGroup(listBlocks: any, opts: any = {}) {
    const wrap = el("div", { class: "slide-list-group" });
    for (let i = 0; i < listBlocks.length; i++) {
      const b = listBlocks[i];
      const depth = Math.max(0, Number(b.depth) || 0);
      let marker = "•";
      if (b.type === "todo") marker = b.checked ? "☑" : "☐";
      else if (b.type === "numbered") {
        let n = 1;
        for (let j = i - 1; j >= 0; j--) {
          const prev = listBlocks[j];
          if (prev.type !== "numbered" || (prev.depth || 0) < depth) break;
          if ((prev.depth || 0) === depth) n++;
        }
        marker = `${n}.`;
      }
      const row = el("div", {
        class: `slide-list-row slide-list-${b.type}`,
        style: depth ? `--slide-indent:${depth * 1.1}em` : null,
      },
        el("span", { class: "slide-list-marker", "aria-hidden": "true" }, marker),
        slideInlineNode("span", b.text || "", "slide-list-text"),
      );
      opts.markBlockStep?.(row, b);
      wrap.append(row);
    }
    return wrap;
  }


  function renderSlideImageBlock(block: any) {
    const info = parseImageLine(block.text || "");
    if (!info) return el("div", { class: "slide-image-missing" }, "Invalid image");
    const img = el("img", { class: "slide-image", src: assetFileUrl(info.path), alt: info.alt || "", draggable: "false" });
    if (info.fill === "container" || info.width) img.style.objectFit = "cover";
    return img;
  }

  function renderSlideTableBlock(block: any) {
    let model = null;
    try { model = parseTable(block.text || ""); } catch { model = null; }
    if (!model || !Array.isArray(model.columns) || !model.columns.length || !Array.isArray(model.rows) || !model.rows.length) {
      return el("pre", { class: "slide-code" }, block.text || "");
    }
    const useHead = model.headerRow === true;
    const table = el("table", { class: "slide-table" });
    const tbody = el("tbody");
    model.rows.forEach((row: any, ri: any) => {
      const tr = el("tr");
      model.columns.forEach((col: any) => {
        const td = el(useHead && ri === 0 ? "th" : "td");
        td.innerHTML = renderInlineHtml(cellText(model, row.id, col.key) || "");
        tr.append(td);
      });
      tbody.append(tr);
    });
    table.append(tbody);
    return table;
  }

  /** Read-only snapshot of an inline database block for a slide. Loads the
   *  source table through the same page-local scope as the editor block. */
  function renderSlideInlineDatabase(block: any, opts: any = {}) {
    const wrap = el("div", { class: "slide-inline-db" });
    wrap.setAttribute("inert", "");
    const config = parseInlineConfig(block.text);
    if (!config) {
      wrap.append(el("div", { class: "slide-missing" }, "Invalid inline database"));
      return wrap;
    }
    const pageId = opts.pageId || (state.selection.kind === "page" ? state.selection.id : "");
    if (!pageId) {
      wrap.append(el("div", { class: "slide-missing" }, "Inline database"));
      return wrap;
    }
    const key = inlineKeyFor(pageId, config.id);
    const nextText = serializeInlineConfig(config);
    let scope = ensureInlineScope(key, pageId, config);
    if ((scope.config ? serializeInlineConfig(scope.config) : "") !== nextText) {
      scope.config = config;
      scope.tableId = config.table_id;
      scope.data = null;
      scope.error = "";
      scope.loading = false;
    }
    if (!scope.data && !scope.loading && !scope.error) {
      loadInlineTable(key).then(() => refreshSlideInlineViews());
    }
    if (scope.error) {
      wrap.append(el("div", { class: "slide-missing slide-inline-db-error" }, scope.error || "Could not load database"));
      return wrap;
    }
    if (!scope.data) {
      wrap.append(el("div", { class: "slide-missing slide-inline-db-loading" }, "Loading database…"));
      return wrap;
    }
    const st = tableViewState(key);
    if (!st.sessionView) st.activeViewId = scope.data.active_view_id ?? null;
    bumpForceReadonly(1);
    try {
      const table = renderEditableTable(key, scope.data);
      wrap.append(table);
    } catch {
      wrap.append(el("div", { class: "slide-missing" }, "Could not render database"));
    } finally {
      bumpForceReadonly(-1);
    }
    return wrap;
  }

  function renderSlideGroup(group: any, opts: any = {}) {
    if (!group) return null;
    const mark = (node: any, b: any) => { opts.markBlockStep?.(node, b); return node; };
    if (group.kind === "columns") {
      const n = Math.max(2, group.columnsCount || group.columns?.length || 2);
      const weights: number[] = Array.isArray(group.weights) ? group.weights.map((w: any) => Math.max(1, Math.min(4, Number(w) || 1))) : [];
      const weighted = weights.length === n && weights.some((w) => w > 1);
      const template = weighted ? weights.map((w) => `minmax(0,${w}fr)`).join(" ") : `repeat(${n},minmax(0,1fr))`;
      return el("div", { class: `slide-columns${weighted ? " slide-columns-weighted" : ""}`, style: `grid-template-columns:${template}` },
        ...(group.columns || []).map((colGroups: any, ci: number) => el("div", { class: "slide-column", "data-column-weight": String(weights[ci] ?? 1) },
          ...(colGroups || []).map((g: any) => renderSlideGroup(g, opts)).filter(Boolean))));
    }
    if (group.kind === "box") {
      const variant = ["note", "tip", "warn", "success", "danger"].includes(group.variant) ? group.variant : "note";
      const box = el("div", { class: `slide-box slide-box-${variant}` },
        group.title ? el("div", { class: "slide-box-title" }, String(group.title)) : null,
        el("div", { class: "slide-box-body" },
          ...(group.children || []).map((g: any) => renderSlideGroup(g, opts)).filter(Boolean)));
      if (Array.isArray(group.blocks)) mark(box, group.blocks.length === 1 ? group.blocks[0] : group.blocks);
      return box;
    }
    if (group.kind === "images") {
      const count = group.blocks.length;
      return el("div", { class: `slide-image-grid slide-image-grid-${Math.min(count, 4)}` },
        ...group.blocks.map((b: any) => mark(renderSlideImageBlock(b), b)));
    }
    if (group.kind === "list") return renderSlideListGroup(group.blocks, opts);
    const b = group.block || {};
    if (/^h[1-4]$/.test(b.type)) return mark(slideInlineNode(b.type, b.text || "", `slide-heading slide-${b.type}`), b);
    if (b.type === "quote") return mark(slideInlineNode("blockquote", b.text || "", "slide-quote"), b);
    if (b.type === "spoiler") return mark(slideInlineNode("p", b.text || "", "slide-spoiler"), b);
    if (b.type === "code" && String(b.lang || "").trim().toLowerCase() === "button") {
      const parsedBtn = parseButtonConfig(b.text || "");
      const cfg = parsedBtn.ok ? parsedBtn.config : null;
      const action = cfg && Array.isArray(cfg.actions) ? cfg.actions.find((a: any) => a && a.type === "open" && a.targetId) : null;
      const quizId = action && action.target === "page" ? action.targetId : "";
      const targetEl = quizId ? (state.elements || []).find((x: any) => x.id === quizId) : null;
      const targetType = String((targetEl && (targetEl.page_type || targetEl.properties?.page_type)) || "").trim();
      const isQuizLaunch = !!(quizId && targetEl && targetEl.kind === "page" && targetType === "quiz");
      const btn = el("button", {
        class: `slide-launch-button slide-launch-button-${cfg?.size || "medium"} slide-launch-button-${cfg?.color || "accent"}${!parsedBtn.ok ? " invalid" : ""}`,
        type: "button",
        title: parsedBtn.ok ? (isQuizLaunch ? `Start quiz: ${targetEl?.title || "Quiz"}` : cfg.label) : parsedBtn.error,
        onclick: (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          if (!parsedBtn.ok) return;
          if (isQuizLaunch) {
            if (typeof opts.onLaunchQuiz === "function") void opts.onLaunchQuiz(quizId);
            else void openQuizPlayerFromSlide(quizId);
          }
        },
      }, cfg ? cfg.label : "Button");
      if (!parsedBtn.ok) btn.append(el("span", { class: "slide-button-error" }, parsedBtn.error));
      return mark(el("div", { class: "slide-launch-button-wrap" }, btn), b);
    }
    if (b.type === "code" || b.type === "raw") {
      const pre = el("pre", { class: "slide-code" });
      const code = el("code");
      try { code.innerHTML = highlightCode(b.text || "", b.lang || ""); } catch { code.textContent = b.text || ""; }
      pre.append(code);
      return mark(pre, b);
    }
    if (b.type === "image") return el("div", { class: "slide-image-grid slide-image-grid-1" }, mark(renderSlideImageBlock(b), b));
    if (b.type === "video") {
      const info = parseVideoLine(b.text || "");
      if (!info) return mark(el("div", { class: "slide-missing" }, "Invalid video"), b);
      const auto = !opts.thumbnail && !opts.noAutoplay;
      return mark(el("video", {
        class: "slide-video", src: attachmentUrl(info.path),
        controls: "controls", preload: "metadata", playsinline: "true",
        autoplay: auto ? "autoplay" : null,
        muted: auto ? "muted" : null,
      }), b);
    }
    if (b.type === "audio") {
      const info = parseAudioLine(b.text || "");
      if (!info) return mark(el("div", { class: "slide-missing" }, "Invalid audio"), b);
      return mark(el("div", { class: "slide-audio" }, el("audio", { src: attachmentUrl(info.path), controls: "controls", preload: "metadata" })), b);
    }
    if (b.type === "table") return mark(renderSlideTableBlock(b), b);
    if (b.type === "inlinedb") return mark(renderSlideInlineDatabase(b, opts), b);
    if (b.type === "math") {
      const host = el("div", { class: "slide-math math-preview" });
      scheduleMathRender(host, b.text || "", true);
      return mark(host, b);
    }
    if (b.type === "graph") {
      const host = el("div", { class: "slide-graph graph-preview" });
      renderGraphPreview(host, { text: b.text || "", __graphZoom: 1 });
      return mark(host, b);
    }
    if (b.type === "drawing") {
      const wrap = el("div", { class: "slide-drawing" });
      try {
        const parsed = parseDrawingBlock(b.text || "");
        if (!parsed) {
          wrap.append(el("div", { class: "slide-missing" }, "Invalid drawing"));
          return mark(wrap, b);
        }
        let scene = parsed;
        const embedRef = normalizeDrawingRef(parsed.ref);
        if (embedRef) {
          const cached = state.drawingRefs[drawingRefKey(embedRef)];
          if (!cached || cached.loading) {
            if (!cached) {
              void loadDrawingRef(embedRef).then(() => refreshSlideDrawingViews());
            }
            wrap.append(el("div", { class: "slide-missing slide-drawing-loading" }, "Loading drawing…"));
            return mark(wrap, b);
          }
          if (cached.error || !cached.scene) {
            wrap.append(el("div", { class: "slide-missing slide-drawing-error" }, cached.error || "Drawing not found"));
            return mark(wrap, b);
          }
          scene = { ...cached.scene };
          const crop = parsed.crop || cached.scene.crop;
          if (crop) scene.crop = crop;
        }
        if (!Array.isArray(scene.elements) || !scene.elements.length) {
          wrap.append(el("div", { class: "slide-missing" }, "Empty drawing"));
          return mark(wrap, b);
        }
        const view = scene.crop || DRAWING_DEFAULT_VIEW;
        wrap.innerHTML = renderDrawingSvg(scene, {
          view,
          palette: drawingHighlightPalette(),
          background: "transparent",
          ink: "currentColor",
          resolveLink: drawingLinkResolver(),
        });
      } catch { /* fall back to text */ }
      if (!wrap.childNodes.length) wrap.append(el("div", { class: "slide-missing" }, "Drawing"));
      return mark(wrap, b);
    }
    if (b.type === "link") {
      const info = parseLinkLine(b.text || "");
      if (!info) return mark(slideInlineNode("p", b.text || "", "slide-paragraph"), b);
      const meta = info.meta || {};
      if (info.style === "embed") {
        const vid = meta.videoId || youtubeId(info.url);
        if (vid) {
          const src = youtubeEmbedSrc(state.embedOrigin || "", vid, { url: info.url, meta });
          return mark(el("div", { class: "slide-video-embed" },
            el("iframe", {
              src,
              allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen",
              allowfullscreen: "true", frameborder: "0", loading: "lazy",
              title: meta.title || "YouTube video",
            }),
          ), b);
        }
      }
      return mark(el("a", { class: "slide-link-card", href: info.url, onclick: (e: any) => { e.preventDefault(); api.openExternal?.(info.url); } },
        meta.image ? el("img", { class: "slide-link-image", src: meta.image, alt: "", draggable: "false" }) : null,
        el("span", { class: "slide-link-body" },
          el("span", { class: "slide-link-title" }, meta.title || info.url),
          meta.description ? el("span", { class: "slide-link-desc" }, meta.description) : null,
          el("span", { class: "slide-link-url" }, info.url),
        ),
      ), b);
    }
    if (b.type === "pagelink") {
      const m = /^\[\[([^\]]+)\]\]$/.exec(String(b.text || "").trim());
      const target = m ? state.elements.find((x: any) => x.id === m[1]) : null;
      const targetProps = target?.properties || target?.data?.properties || {};
      const targetType = String(target?.page_type || targetProps.page_type || "").trim();
      const isQuizTarget = !!(m && target && target.kind === "page" && targetType === "quiz");
      const launch = isQuizTarget && opts.allowQuizLaunch && opts.onLaunchQuiz
        ? el("button", {
          class: "slide-quiz-launch-btn", type: "button",
          title: `Start quiz: ${target.title || "Quiz"}`,
          onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); void opts.onLaunchQuiz(m![1]); },
        }, "Start quiz")
        : null;
      return mark(el("div", { class: "slide-link-card slide-pagelink-card" },
        target ? renderIconEl(target.icon, target.icon_image, { className: "slide-page-icon", color: target.icon_color }) : null,
        el("span", { class: "slide-link-body" },
          el("span", { class: "slide-link-title" }, target?.title || m?.[1] || "Missing page"),
          el("span", { class: "slide-link-url" }, isQuizTarget ? "Quiz" : target?.kind === "database" ? "Database" : "Page"),
        ),
        launch,
      ), b);
    }
    return mark(slideInlineNode("p", b.text || "", "slide-paragraph"), b);
  }


  /** Inline theme variables for a slideshow page when it locks a color theme.
   *  Unlocked decks inherit the live app :root variables so theme switches are
   *  instant; a locked deck gets its resolved palette on every slide canvas. */
  function slideThemeOptsForPage(pageData: any) {
    const lock = pageData?.properties?.slide_theme;
    const resolved = resolveSlideshowTheme(lock, state.theme, state.fontOptions);
    if (!resolved.locked) return {};
    return { themeVars: resolved.vars, themeLock: resolved.id };
  }

  /** Render one slide's block list as a 16:9 slide canvas with settings,
   *  adaptive/explicit layout, background image/gradient and step visibility. */
  function renderSlideCanvas(blocks: any, opts: any = {}) {
    const settings = opts.settings || slideSettingsFor(blocks);
    const layout = slideLayoutFor(blocks, settings);
    const gradient = settings.backgroundGradient === "dark" || settings.backgroundGradient === "light" ? settings.backgroundGradient : null;
    const canvas = el("div", {
      class: `slide-canvas slide-layout-${layout}${opts.thumbnail ? " slide-canvas-thumb" : ""}${settings.background ? " slide-has-background" : ""}${gradient === "light" ? " slide-bg-light" : ""}${settings.align === "center" ? " slide-align-center" : settings.align === "left" ? " slide-align-left" : ""}`,
      "data-slide-layout": layout,
    });
    if (opts.themeVars && typeof opts.themeVars === "object") {
      for (const [k, v] of Object.entries(opts.themeVars)) if (k.startsWith("--") && typeof v === "string") canvas.style.setProperty(k, v);
    }
    if (opts.themeLock) canvas.setAttribute("data-slide-theme-lock", opts.themeLock);
    if (settings.background) {
      const bg = el("div", { class: "slide-background", "aria-hidden": "true" });
      if (String(settings.background).startsWith("assets/")) {
        bg.append(el("img", {
          class: "slide-background-image", src: assetFileUrl(settings.background), alt: "", draggable: "false",
          style: `object-fit:${settings.backgroundFit === "contain" ? "contain" : "cover"};object-position:${settings.backgroundPosition || "center"}`,
        }));
      }
      const dim = settings.backgroundDim == null ? 35 : Math.max(0, Math.min(100, Number(settings.backgroundDim) || 0));
      bg.append(el("div", { class: "slide-background-dim", style: `opacity:${dim / 100}` }));
      if (gradient) {
        const strength = settings.backgroundGradientStrength == null ? 65 : Math.max(0, Math.min(100, Number(settings.backgroundGradientStrength) || 0));
        bg.append(el("div", {
          class: `slide-background-gradient slide-background-gradient-${gradient}`,
          style: `opacity:${strength / 100}`,
        }));
      }
      canvas.append(bg);
    }
    // The canvas is the inline-size query container; its inner layer carries
    // the padding/gap/type styles so cqw units resolve against the full slide
    // width instead of the content box left after padding.
    const inner = el("div", { class: "slide-canvas-inner" });
    canvas.append(inner);
    // Step blocks reserve their layout space (hidden via visibility) so already
    // visible text never jumps when the presenter reveals the next step.
    const steps = splitSlideSteps(blocks);
    const stepOf = new Map();
    steps.forEach((stepBlocks: any, si: any) => { for (const b of stepBlocks) stepOf.set(b, si); });
    const maxStep = steps.length - 1;
    const visibleMax = opts.stepLimit != null
      ? Math.max(0, Math.min(maxStep, Math.trunc(Number(opts.stepLimit)) || 0))
      : maxStep;
    const markBlockStep = opts.thumbnail ? null : (node: any, blockOrBlocks: any) => {
      if (!node || maxStep <= 0) return node;
      const list = Array.isArray(blockOrBlocks) ? blockOrBlocks : [blockOrBlocks];
      let step = 0;
      for (const b of list) {
        if (stepOf.has(b)) step = Math.max(step, stepOf.get(b));
      }
      node.setAttribute("data-slide-step", String(step));
      if (step > visibleMax) {
        node.classList.add("slide-step-future");
        node.setAttribute("aria-hidden", "true");
      } else {
        node.classList.remove("slide-step-future");
        node.removeAttribute("aria-hidden");
        if (opts.animateSteps && step === visibleMax) node.classList.add("slide-step-enter");
      }
      return node;
    };
    const groupOpts = { ...opts, markBlockStep };
    const groups = groupSlideBlocks(blocks);
    const groupBlocks = (group: any) => {
      if (!group) return [];
      if (group.kind === "columns") return (group.columns || []).flatMap((col: any) => (col || []).flatMap(groupBlocks));
      if (group.kind === "box") return (group.blocks || (group.children || []).flatMap(groupBlocks));
      if (group.blocks) return group.blocks;
      return group.block ? [group.block] : [];
    };
    const groupStepSpan = (group: any) => {
      const list = groupBlocks(group);
      let min = Infinity;
      let max = -Infinity;
      for (const b of list) {
        const s = stepOf.has(b) ? stepOf.get(b) : 0;
        min = Math.min(min, s);
        max = Math.max(max, s);
      }
      return { min, max };
    };
    if (!groups.length) {
      inner.append(el("div", { class: "slide-empty" }, "Empty slide"));
      return canvas;
    }
    if (layout === "cards") {
      const headings = groups.filter((g: any) => /^h[1-4]$/.test(g.kind));
      const cards = groups.filter((g: any) => !/^h[1-4]$/.test(g.kind));
      for (const h of headings) inner.append(renderSlideGroup(h, groupOpts));
      const grid = el("div", { class: `slide-cards-grid slide-cards-${Math.min(cards.length, 4)}` },
        ...cards.map((c: any) => {
          const span = groupStepSpan(c);
          const splitAcrossSteps = span.min !== span.max;
          // An explicit `::: box` is already a card: render it as the card itself.
          if (c.kind === "box") {
            const box = renderSlideGroup(c, splitAcrossSteps ? groupOpts : { ...groupOpts, markBlockStep: null });
            if (box) box.classList.add("slide-card-box");
            return box;
          }
          const card = el("div", { class: "slide-card" },
            renderSlideGroup(c, splitAcrossSteps ? groupOpts : { ...groupOpts, markBlockStep: null }));
          if (!splitAcrossSteps) markBlockStep?.(card, groupBlocks(c));
          return card;
        }));
      inner.append(grid);
      return canvas;
    }
    if (layout === "split" || layout === "media-left") {
      const headings = groups.filter((g: any) => /^h[1-4]$/.test(g.kind));
      for (const h of headings) inner.append(renderSlideGroup(h, groupOpts));
      const rest = groups.filter((g: any) => !/^h[1-4]$/.test(g.kind));
      const mediaKinds = new Set(["images", "image", "video", "drawing"]);
      const media = rest.filter((g: any) => mediaKinds.has(g.kind));
      const text = rest.filter((g: any) => !mediaKinds.has(g.kind));
      let left;
      let right;
      if (media.length && text.length) {
        if (layout === "media-left") { left = media; right = text; }
        else { left = text; right = media; }
      } else {
        const half = Math.ceil(rest.length / 2);
        left = rest.slice(0, half);
        right = rest.slice(half);
      }
      const col = (items: any) => el("div", { class: "slide-split-col" },
        ...items.map((g: any) => renderSlideGroup(g, groupOpts)).filter(Boolean));
      inner.append(el("div", { class: "slide-split-grid" }, col(left), col(right)));
      return canvas;
    }
    if (layout === "columns-2" || layout === "columns-3" || layout === "columns-4") {
      const n = layout === "columns-4" ? 4 : layout === "columns-3" ? 3 : 2;
      const headings = groups.filter((g: any) => /^h[1-4]$/.test(g.kind));
      for (const h of headings) inner.append(renderSlideGroup(h, groupOpts));
      const rest = groups.filter((g: any) => !/^h[1-4]$/.test(g.kind));
      if (rest.length) {
        const per = Math.ceil(rest.length / n);
        const cols = [];
        for (let c = 0; c < n; c++) {
          const items = rest.slice(c * per, (c + 1) * per);
          cols.push(el("div", { class: "slide-column" },
            ...items.map((g: any) => renderSlideGroup(g, groupOpts)).filter(Boolean)));
        }
        inner.append(el("div", { class: "slide-columns slide-columns-fill", style: `grid-template-columns:repeat(${n},minmax(0,1fr))` }, ...cols));
      }
      return canvas;
    }
    if (layout === "sidebar-left" || layout === "sidebar-right") {
      const headings = groups.filter((g: any) => /^h[1-4]$/.test(g.kind));
      for (const h of headings) inner.append(renderSlideGroup(h, groupOpts));
      const rest = groups.filter((g: any) => !/^h[1-4]$/.test(g.kind));
      const mediaKinds = new Set(["images", "image", "video", "drawing"]);
      const media = rest.filter((g: any) => mediaKinds.has(g.kind));
      const text = rest.filter((g: any) => !mediaKinds.has(g.kind));
      let side: any[] = [];
      let mainItems = rest;
      if (media.length && text.length) { side = media; mainItems = text; }
      else if (rest.length >= 2) { side = [rest[0]]; mainItems = rest.slice(1); }
      const sideCol = el("div", { class: "slide-sidebar-col" },
        ...side.map((g: any) => renderSlideGroup(g, groupOpts)).filter(Boolean));
      const mainCol = el("div", { class: "slide-sidebar-main" },
        ...mainItems.map((g: any) => renderSlideGroup(g, groupOpts)).filter(Boolean));
      const sideLeft = layout === "sidebar-left";
      if (side.length) {
        inner.append(el("div", {
          class: `slide-sidebar-grid slide-sidebar-${sideLeft ? "left" : "right"}`,
          style: `grid-template-columns:${sideLeft ? "minmax(0,1fr) minmax(0,2fr)" : "minmax(0,2fr) minmax(0,1fr)"}`,
        }, ...(sideLeft ? [sideCol, mainCol] : [mainCol, sideCol])));
      } else {
        inner.append(mainCol);
      }
      return canvas;
    }
    if (layout === "comparison") {
      const headingIdx = groups.map((g: any, idx: any) => (/^h[1-4]$/.test(g.kind) ? idx : -1)).filter((idx: any) => idx >= 0);
      let left;
      let right;
      if (headingIdx.length >= 2) {
        const at = headingIdx[1];
        left = groups.slice(0, at);
        right = groups.slice(at);
      } else {
        const half = Math.ceil(groups.length / 2);
        left = groups.slice(0, half);
        right = groups.slice(half);
      }
      const col = (items: any) => el("div", { class: "slide-comparison-col" },
        ...items.map((g: any) => renderSlideGroup(g, groupOpts)).filter(Boolean));
      inner.append(el("div", { class: "slide-comparison-grid" }, col(left), col(right)));
      return canvas;
    }
    if (layout === "full-image") {
      const mediaKinds = new Set(["images", "image", "video"]);
      const media = groups.filter((g: any) => mediaKinds.has(g.kind));
      const rest = groups.filter((g: any) => !mediaKinds.has(g.kind));
      if (media.length) {
        canvas.classList.add("slide-full-image-has-media");
        for (const g of media) inner.append(renderSlideGroup(g, groupOpts));
        if (rest.length) {
          inner.append(el("div", { class: "slide-full-image-caption" },
            ...rest.map((g: any) => renderSlideGroup(g, groupOpts)).filter(Boolean)));
        }
      } else {
        for (const g of groups) inner.append(renderSlideGroup(g, groupOpts));
      }
      return canvas;
    }
    for (const g of groups) inner.append(renderSlideGroup(g, groupOpts));
    return canvas;
  }


  function activeSlideIndexForPage() {
    const blocks = editorBlocks();
    if (Number.isInteger(state.slidesHeaderIndex)) {
      const count = splitSlides(blocks).length;
      if (state.slidesHeaderIndex >= 0 && state.slidesHeaderIndex < count) return state.slidesHeaderIndex;
    }
    let idx = blocks.findIndex((b: any) => String(b.__uid) === String(state.activeBlockUid));
    if (idx < 0) {
      const sel = window.getSelection();
      const n = sel && sel.anchorNode ? sel.anchorNode : null;
      const elNode: any = n && (n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement);
      const row = elNode?.closest?.(".block-row");
      if (row) idx = blocks.findIndex((b: any) => String(b.__uid) === String(row.dataset.blockUid));
    }
    return slideIndexForBlock(blocks, idx < 0 ? 0 : idx);
  }

  // ---- Slide settings popover (per-slide block + page default transition) ----
  let slidesSettingsPopover: any = null;

  function closeSlideSettingsPopover() {
    if (!slidesSettingsPopover) return;
    slidesSettingsPopover.cleanup?.();
    slidesSettingsPopover.el?.remove();
    slidesSettingsPopover = null;
  }

  // ---- Slide syntax help popover (the preview header's ? button) -----------
  let slidesHelpPopover: any = null;

  function closeSlideHelpPopover() {
    if (!slidesHelpPopover) return;
    slidesHelpPopover.cleanup?.();
    slidesHelpPopover.el?.remove();
    slidesHelpPopover = null;
  }

  /** Open (or close, when already open for this anchor) the slide syntax
   *  cheat sheet popover: dividers, steps, boxes, columns, nesting and the
   *  Cards grouping rule, with a copyable markdown example. */
  function openSlideHelpPopover(anchor: any) {
    const wasOpen = !!slidesHelpPopover;
    closeSlideHelpPopover();
    closeSlideSettingsPopover();
    if (wasOpen) return;
    const pop = el("div", { class: "slides-help-popover", role: "dialog", "aria-label": "Slide syntax" });
    pop.append(
      el("div", { class: "slides-settings-title" }, "Slide syntax"),
      el("span", { class: "slides-help-intro" },
        "Each slide is separated by ---. Group blocks into cards with ::: box and lay them out with ::: columns."),
    );
    const columns = el("div", { class: "slides-help-columns" });
    for (const section of SLIDE_SYNTAX_HELP) {
      const items = section.items.map((item: any) => el("div", { class: "slides-help-item" },
        el("pre", { class: "slides-help-code" }, el("code", {}, item.syntax)),
        el("span", { class: "slides-help-text" }, item.text),
      ));
      columns.append(el("div", { class: "slides-help-section" },
        el("div", { class: "slides-help-section-title" }, section.title),
        ...items,
      ));
    }
    columns.append(
      el("div", { class: "slides-help-section" },
        el("div", { class: "slides-help-section-title" }, "Example — two columns of boxes"),
        el("pre", { class: "slides-help-code slides-help-example" }, el("code", {}, SLIDE_SYNTAX_EXAMPLE)),
        el("span", { class: "slides-help-text" }, "Paste this markdown into a slide and it renders as two boxes side by side, the right one twice as wide."),
      ),
    );
    pop.append(columns);
    pop.style.position = "fixed";
    pop.style.left = "12px";
    pop.style.top = "12px";
    pop.style.visibility = "hidden";
    document.body.append(pop);
    pop.style.maxHeight = `${Math.max(60, window.innerHeight - 24)}px`;
    // Prefer sitting beside the preview (like the settings popover); when that
    // forces a cramped scroll (narrow/short windows), allow covering the
    // preview so the whole cheat sheet is readable at once.
    const position = () => {
      // Measure the natural height first (a previous max-height clamp must not
      // feed back into the placement).
      pop.style.maxHeight = "none";
      positionSlidesSettingsPopover(pop, anchor);
      if (pop.scrollHeight > pop.getBoundingClientRect().height + 4) {
        pop.style.maxHeight = "none";
        positionSlidesSettingsPopover(pop, anchor, { avoidPreview: false });
      }
    };
    position();
    pop.style.visibility = "";
    const repositionOnResize = () => {
      if (!pop.isConnected) return;
      if (anchor && anchor.isConnected) position();
    };
    window.addEventListener("resize", repositionOnResize);
    const onDocDown = (e: any) => {
      if (pop.contains(e.target)) return;
      if (anchor && anchor.contains(e.target)) return;
      closeSlideHelpPopover();
    };
    const onDocKey = (e: any) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      closeSlideHelpPopover();
    };
    document.addEventListener("mousedown", onDocDown, true);
    document.addEventListener("keydown", onDocKey, true);
    slidesHelpPopover = {
      el: pop,
      cleanup: () => {
        document.removeEventListener("mousedown", onDocDown, true);
        document.removeEventListener("keydown", onDocKey, true);
        window.removeEventListener("resize", repositionOnResize);
      },
    };
  }

  /** Apply a settings patch to the slide at `slideIndex`: update its ```slide
   *  JSON block in place, insert one at the top of the slide when missing, or
   *  remove it when all settings are cleared. */
  function patchSlideSettings(slideIndex: any, patch: any) {
    const sel = state.selection;
    if (!sel || sel.kind !== "page" || !sel.data || !isSlidesPageData(sel.data) || currentReadonly()) return false;
    const blocks = editorBlocks();
    const range = slideBlockRange(blocks, slideIndex) || { start: 0, end: blocks.length };
    const content = blocks.slice(range.start, range.end);
    const settings = slideSettingsFor(content);
    const next = mergeSlideSettings(settings, patch);
    const existingIdx = blocks.findIndex((b: any, i: any) => i >= range.start && i < range.end && isSlideSettingsBlock(b));
    const serialized = serializeSlideSettings(next);
    if (!serialized) {
      if (existingIdx >= 0) blocks.splice(existingIdx, 1);
    } else if (existingIdx >= 0) {
      blocks[existingIdx].text = serialized;
    } else {
      const b = newBlock("code", serialized);
      b.lang = "slide";
      b.__uid = blockEditorData().__uid.next++;
      blocks.splice(range.start, 0, b);
    }
    blocksCommit();
    closeSlideSettingsPopover();
    rerenderMain();
    return true;
  }

  /** Update speaker notes for one slide in place (without rerendering the
   *  editor on each keystroke). Stored in the slide's ```slide settings block. */
  function setSlideSpeakerNotes(slideIndex: any, notes: any, opts: any = {}) {
    const sel = state.selection;
    if (!sel || sel.kind !== "page" || !sel.data || !isSlidesPageData(sel.data) || currentReadonly()) return false;
    const blocks = editorBlocks();
    const range = slideBlockRange(blocks, slideIndex) || { start: 0, end: blocks.length };
    const content = blocks.slice(range.start, range.end);
    const settings = slideSettingsFor(content);
    const next = mergeSlideSettings(settings, { notes: notes == null || !String(notes).trim() ? null : notes });
    const existingIdx = blocks.findIndex((b: any, i: any) => i >= range.start && i < range.end && isSlideSettingsBlock(b));
    const serialized = serializeSlideSettings(next);
    if (!serialized) {
      if (existingIdx >= 0) blocks.splice(existingIdx, 1);
    } else if (existingIdx >= 0) {
      blocks[existingIdx].text = serialized;
    } else {
      const b = newBlock("code", serialized);
      b.lang = "slide";
      b.__uid = blockEditorData().__uid.next++;
      blocks.splice(range.start, 0, b);
    }
    blocksCommit();
    if (opts.rerender === true) {
      closeSlideSettingsPopover();
      rerenderMain();
    }
    return true;
  }

  /** Pick an image, store it as a workspace asset and use it as the slide
   *  background. */
  function pickSlideBackgroundImage(slideIndex: any) {
    const pageId = state.selection.kind === "page" ? state.selection.id : null;
    if (!pageId) return;
    openMediaLibraryPicker({ kind: "image", title: "Choose slide background", onPick: (path: any) => {
      if (state.selection.kind !== "page" || state.selection.id !== pageId) return;
      patchSlideSettings(slideIndex, { background: path });
    } });
  }

  /** Tiny wireframe schematic for a slide layout option in the picker. */
  function slideLayoutMini(id: any) {
    const line = (strong = false) => el("span", { class: `slm-line${strong ? " strong" : ""}` });
    const box = () => el("span", { class: "slm-box" });
    const col = (...kids: any[]) => el("span", { class: "slm-col" }, ...kids);
    const row = (...kids: any[]) => el("span", { class: "slm-row" }, ...kids);
    const mini = (cls: any, ...kids: any[]) => el("span", { class: `slides-layout-mini${cls ? ` ${cls}` : ""}` }, ...kids);
    switch (id) {
      case "title": return mini("slm-center", line(true), line());
      case "section": return mini("slm-center", line(true));
      case "content": return mini("", line(true), line(), line());
      case "media": return mini("", line(true), box());
      case "split": return mini("", line(true), row(col(line(), line(), line()), col(box())));
      case "media-left": return mini("", line(true), row(col(box()), col(line(), line(), line())));
      case "sidebar-left": return mini("", line(true), row(el("span", { class: "slm-col", style: "flex:1" }, box()), el("span", { class: "slm-col", style: "flex:2" }, line(), line(), line())));
      case "sidebar-right": return mini("", line(true), row(el("span", { class: "slm-col", style: "flex:2" }, line(), line(), line()), el("span", { class: "slm-col", style: "flex:1" }, box())));
      case "columns-2": return mini("", line(true), row(col(line(), line()), col(line(), line())));
      case "columns-3": return mini("", line(true), row(col(line(), line()), col(line(), line()), col(line(), line())));
      case "columns-4": return mini("", line(true), row(col(line(), line()), col(line(), line()), col(line(), line()), col(line(), line())));
      case "comparison": return mini("", row(col(line(true), line(), line()), col(line(true), line(), line())));
      case "cards": return mini("", line(true), row(box(), box(), box()));
      case "image-grid": return mini("", row(box(), box()), row(box(), box()));
      case "full-image": return mini("slm-filled", box(), line());
      case "quote": return mini("slm-center", line(true), line());
      case "statement": return mini("slm-center", line(true), line(true));
      case "center": return mini("slm-center", line(true), line(), line());
      case "cover": return mini("slm-cover", line(true), line());
      default: return mini("", line(), line(), line());
    }
  }

  /** Keep the settings popover inside the window and out of the slide preview
   *  pane so changes can be previewed live: left of the preview on wide split
   *  layouts, above/below it when stacked; scrolls internally when too tall.
   *  `avoidPreview: false` drops the preview-avoidance (the help popover may
   *  cover the preview rather than shrink to a cramped scroller). */
  function positionSlidesSettingsPopover(pop: any, anchor: any, opts: { avoidPreview?: boolean } = {}) {
    const rect = pop.getBoundingClientRect();
    const previewEl = document.querySelector("[data-slides-preview]");
    const previewRect = opts.avoidPreview === false ? null : previewEl?.getBoundingClientRect?.();
    const anchorRect = anchor?.getBoundingClientRect?.();
    const placement = chooseSlideSettingsPlacement({
      popover: { width: rect.width || 360, height: rect.height || 1 },
      anchor: anchorRect && anchorRect.width > 0 ? {
        left: anchorRect.left, top: anchorRect.top, width: anchorRect.width, height: anchorRect.height,
      } : null,
      preview: previewRect && previewRect.width > 0 && previewRect.height > 0 ? {
        left: previewRect.left, top: previewRect.top, width: previewRect.width, height: previewRect.height,
      } : null,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      gap: 12, margin: 12,
    });
    pop.style.left = `${Math.round(placement.left)}px`;
    pop.style.top = `${Math.round(placement.top)}px`;
    pop.style.maxHeight = `${Math.max(60, Math.floor(placement.maxHeight))}px`;
    pop.dataset.placement = placement.placement;
  }

  function openSlideSettingsPopover(slideIndex: any, anchor: any) {
    closeSlideSettingsPopover();
    const sel = state.selection;
    if (!sel || sel.kind !== "page" || !sel.data || !isSlidesPageData(sel.data) || currentReadonly()) return;
    const blocks = editorBlocks();
    const range = slideBlockRange(blocks, slideIndex);
    const slideBlocks = range ? blocks.slice(range.start, range.end) : blocks;
    const settings = slideSettingsFor(slideBlocks);
    const pageId = sel.id;
    const pageTransition = normalizeSlideTransition(sel.data.properties?.slide_transition) || "";
    const titleCase = (s: any) => s.replace(/(^|[- ])(\w)/g, (m: any, sep: any, ch: any) => (sep === "-" ? " " : sep) + ch.toUpperCase());
    const makeSelect = (value: any, options: any, onChange: any) => {
      const s = el("select", { class: "form-input", onchange: (e: any) => onChange(e.target.value) },
        ...options.map(([v, label]: any) => el("option", { value: v }, label)));
      s.value = value;
      return s;
    };
    const field = (label: any, control: any) => el("div", { class: "slides-settings-field" }, el("span", {}, label), control);
    const pop = el("div", { class: "slides-settings-popover", role: "dialog", "aria-label": "Slide settings" });
    pop.append(el("div", { class: "slides-settings-title" }, `Slide ${slideIndex + 1} settings`));

    const currentLayout = settings.layout || "auto";
    const layoutGrid = el("div", { class: "slides-layout-picker", role: "group", "aria-label": "Slide layout" });
    const layoutButtons: any[] = [];
    const previewSettingsCanvas = (override: any) => {
      const oldCanvas = document.querySelector("[data-slides-preview] .slides-preview-canvas");
      if (!oldCanvas || !oldCanvas.isConnected) return;
      const nextCanvas = renderSlideCanvas(slideBlocks, { settings: override, pageId, ...slideThemeOptsForPage(sel.data) });
      nextCanvas.classList.add("slides-preview-canvas");
      oldCanvas.replaceWith(nextCanvas);
    };
    const previewLayoutCanvas = (layoutId: any) => {
      previewSettingsCanvas(mergeSlideSettings(settings, layoutId === "auto" ? { layout: null } : { layout: layoutId }));
    };
    const setLayoutPreview = (layoutId: any) => {
      for (const b of layoutButtons) {
        const on = b.dataset.layout === layoutId;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      }
      previewLayoutCanvas(layoutId);
    };
    for (const info of SLIDE_LAYOUT_INFO) {
      const active = info.id === currentLayout;
      const btn = el("button", {
        class: `slides-layout-option${active ? " active" : ""}`,
        type: "button",
        title: info.hint,
        "aria-label": `${info.label} layout — ${info.hint}`,
        "aria-pressed": active ? "true" : "false",
        "data-layout": info.id,
        onmouseenter: () => setLayoutPreview(info.id),
        onfocus: () => setLayoutPreview(info.id),
        onclick: (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          patchSlideSettings(slideIndex, { layout: info.id === "auto" ? null : info.id });
        },
      }, slideLayoutMini(info.id), el("span", { class: "slides-layout-option-label" }, info.label));
      layoutButtons.push(btn);
      layoutGrid.append(btn);
    }
    layoutGrid.addEventListener("mouseleave", () => setLayoutPreview(currentLayout));
    layoutGrid.addEventListener("focusout", (e: any) => {
      if (!layoutGrid.contains(e.relatedTarget)) setLayoutPreview(currentLayout);
    });
    pop.append(el("div", { class: "slides-settings-field" }, el("span", {}, "Layout"), layoutGrid));
    pop.append(field("Alignment", makeSelect(settings.align || "", [["", "Auto"], ["left", "Left"], ["center", "Center"]], (v: any) => patchSlideSettings(slideIndex, { align: v || null }))));

    const bgField = el("div", { class: "slides-settings-field" }, el("span", {}, "Background image"));
    const bgRow = el("div", { class: "slides-settings-row" });
    if (settings.background) {
      bgRow.append(
        el("span", { class: "slides-settings-bg-path", title: settings.background }, settings.background),
        el("button", { class: "small-btn", type: "button", onclick: (e: any) => { e.preventDefault(); patchSlideSettings(slideIndex, { background: null, backgroundFit: null, backgroundPosition: null, backgroundDim: null, backgroundGradient: null, backgroundGradientStrength: null }); } }, "Remove"),
      );
    }
    bgRow.append(el("button", { class: "small-btn", type: "button", onclick: (e: any) => { e.preventDefault(); void pickSlideBackgroundImage(slideIndex); } }, settings.background ? "Change image…" : "Choose image…"));
    bgField.append(bgRow);
    pop.append(bgField);

    if (settings.background) {
      pop.append(field("Background fit", makeSelect(settings.backgroundFit || "cover", [["cover", "Cover"], ["contain", "Contain"]], (v: any) => patchSlideSettings(slideIndex, { backgroundFit: v }))));
      pop.append(field("Background position", makeSelect(settings.backgroundPosition || "center", [
        ["center", "Center"], ["center top", "Top"], ["center bottom", "Bottom"],
        ["left center", "Left"], ["right center", "Right"],
      ], (v: any) => patchSlideSettings(slideIndex, { backgroundPosition: v === "center" ? null : v }))));
      const dimVal = settings.backgroundDim == null ? 35 : settings.backgroundDim;
      const dimLabel = el("span", { class: "slides-settings-range-val" }, `${dimVal}%`);
      const dimInput = el("input", {
        class: "slides-settings-range", type: "range", min: "0", max: "100", step: "1",
        oninput: (e: any) => {
          dimLabel.textContent = `${e.target.value}%`;
          previewSettingsCanvas(mergeSlideSettings(settings, { backgroundDim: Number(e.target.value) }));
        },
        onchange: (e: any) => patchSlideSettings(slideIndex, { backgroundDim: Number(e.target.value) }),
      });
      dimInput.value = String(dimVal);
      pop.append(field("Darken background", el("div", { class: "slides-settings-row" }, dimInput, dimLabel)));
      pop.append(field("Gradient overlay", makeSelect(settings.backgroundGradient || "", [
        ["", "None"], ["dark", "Darker gradient"], ["light", "Lighter gradient"],
      ], (v: any) => patchSlideSettings(slideIndex, v ? { backgroundGradient: v } : { backgroundGradient: null, backgroundGradientStrength: null }))));
      if (settings.backgroundGradient) {
        const gsVal = settings.backgroundGradientStrength == null ? 65 : settings.backgroundGradientStrength;
        const gsLabel = el("span", { class: "slides-settings-range-val" }, `${gsVal}%`);
        const gsInput = el("input", {
          class: "slides-settings-range", type: "range", min: "0", max: "100", step: "1",
          oninput: (e: any) => {
            gsLabel.textContent = `${e.target.value}%`;
            previewSettingsCanvas(mergeSlideSettings(settings, { backgroundGradientStrength: Number(e.target.value) }));
          },
          onchange: (e: any) => patchSlideSettings(slideIndex, { backgroundGradientStrength: Number(e.target.value) }),
        });
        gsInput.value = String(gsVal);
        pop.append(field("Gradient strength", el("div", { class: "slides-settings-row" }, gsInput, gsLabel)));
      }
    }

    const transitionOptions = [["", "Default (page)"], ...SLIDE_TRANSITIONS.map((t: any) => [t, titleCase(t)])];
    pop.append(field("Transition for this slide", makeSelect(settings.transition || "", transitionOptions, (v: any) => patchSlideSettings(slideIndex, { transition: v || null }))));
    const pageOptions = [["", "Default (slide)"], ...SLIDE_TRANSITIONS.map((t: any) => [t, titleCase(t)])];
    const pageSelect = makeSelect(pageTransition, pageOptions, (v: any) => {
      closeSlideSettingsPopover();
      void savePageProperties(pageId, { slide_transition: v || null });
    });
    pop.append(field("All slides transition", pageSelect));

    const lockedTheme = typeof sel.data.properties?.slide_theme === "string" ? sel.data.properties.slide_theme.trim() : "";
    const lockedResolved = resolveSlideshowTheme(lockedTheme, state.theme, state.fontOptions);
    const themeSelect = el("select", { class: "form-input" }, el("option", { value: "" }, "Follow active theme"));
    if (state.omarchy.available) themeSelect.append(el("option", { value: SYSTEM_THEME_ID }, "System (Omarchy)"));
    for (const [label, list] of [["Dark", GENERAL_SCHEMES.filter((sc: any) => sc.dark)], ["Light", GENERAL_SCHEMES.filter((sc: any) => !sc.dark)]] as Array<[string, any[]]>) {
      if (!list.length) continue;
      themeSelect.append(el("optgroup", { label }, ...list.map((sc: any) => el("option", { value: sc.id }, sc.name))));
    }
    if (lockedTheme && !lockedResolved.locked) {
      themeSelect.append(el("option", { value: lockedTheme }, `${lockedTheme} — unavailable (using active theme)`));
    }
    themeSelect.value = lockedTheme;
    themeSelect.addEventListener("change", (e: any) => {
      const v = e.target.value;
      closeSlideSettingsPopover();
      void savePageProperties(pageId, { slide_theme: v || null });
    });
    const themeField = field("Slideshow color theme", themeSelect);
    themeField.append(el("span", { class: "slides-settings-hint" },
      lockedTheme && !lockedResolved.locked
        ? `“${lockedTheme}” is not available, so slides fall back to the active app theme.`
        : lockedResolved.locked
          ? "Locked for this slideshow, even when the app theme changes."
          : "Follows the active app color theme by default."));
    pop.append(themeField);

    pop.style.position = "fixed";
    pop.style.left = "12px";
    pop.style.top = "12px";
    pop.style.visibility = "hidden";
    document.body.append(pop);
    pop.style.maxHeight = `${Math.max(60, window.innerHeight - 24)}px`;
    positionSlidesSettingsPopover(pop, anchor);
    pop.style.visibility = "";
    const repositionOnResize = () => { if (pop.isConnected) positionSlidesSettingsPopover(pop, anchor); };
    window.addEventListener("resize", repositionOnResize);
    const onDocDown = (e: any) => {
      if (pop.contains(e.target)) return;
      if (anchor && anchor.contains(e.target)) return;
      closeSlideSettingsPopover();
    };
    const onDocKey = (e: any) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      closeSlideSettingsPopover();
    };
    document.addEventListener("mousedown", onDocDown, true);
    document.addEventListener("keydown", onDocKey, true);
    slidesSettingsPopover = {
      el: pop,
      cleanup: () => {
        document.removeEventListener("mousedown", onDocDown, true);
        document.removeEventListener("keydown", onDocKey, true);
        window.removeEventListener("resize", repositionOnResize);
        setLayoutPreview(currentLayout);
      },
    };
  }

  function renderSlidesPreviewPanel(host: any, blocks: any, currentIndex: any, pageData: any) {
    if (!host) return;
    closeSlideSettingsPopover();
    const slides = splitSlides(blocks);
    const idx = Math.max(0, Math.min(slides.length - 1, Math.trunc(Number(currentIndex)) || 0));
    const slide = slides[idx] || { blocks: [] };
    const pageId = pageData?.id || (state.selection.kind === "page" ? state.selection.id : "");
    const counter = el("span", { class: "slides-preview-counter" }, `Slide ${idx + 1} of ${slides.length}`);
    const helpBtn = el("button", {
      class: "small-btn slides-help-btn", type: "button", title: "Slide syntax help — boxes, columns, steps",
      "aria-label": "Slide syntax help", "aria-haspopup": "dialog",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openSlideHelpPopover(helpBtn); },
    }, el("span", { class: "mi", "aria-hidden": "true" }, "help"));
    const settingsBtn = !currentReadonly() ? el("button", {
      class: "small-btn slides-settings-btn", type: "button", title: "Slide settings", "aria-label": "Slide settings",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openSlideSettingsPopover(idx, settingsBtn); },
    }, el("span", { class: "mi", "aria-hidden": "true" }, "tune")) : null;
    const presentBtn = el("button", {
      class: "small-btn slides-play-btn", type: "button", title: "Present slides (fullscreen)", "aria-label": "Present slides",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openSlidesPlayer(pageData, blocks, idx); },
    }, el("span", { class: "mi", "aria-hidden": "true" }, "presentation"), "Present");
    const secondBtn = el("button", {
      class: "small-btn slides-second-screen-btn", type: "button",
      title: "Open second screen (presenter view with speaker notes and controls)",
      "aria-label": "Open second screen",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); void openSlidesSecondScreen(pageData, blocks, idx); },
    }, el("span", { class: "mi", "aria-hidden": "true" }, "dual_screen"), "Second screen");
    const canvas = renderSlideCanvas(slide.blocks, { pageId, ...slideThemeOptsForPage(pageData) });
    canvas.classList.add("slides-preview-canvas");
    host.replaceChildren(
      el("div", { class: "slides-preview-head" }, counter, el("div", { class: "slides-preview-actions" }, helpBtn, settingsBtn, secondBtn, presentBtn)),
      canvas,
      el("div", { class: "slides-preview-hint" }, "Type --- on its own line to start a new slide, and +++ for a step within a slide."),
    );
  }

  let slidesPreviewTimer: any = 0;

  /** Trailing debounce for live slide previews while typing: keeps per-key input
   *  handlers free of full slide rendering (which can include databases/drawings). */
  function scheduleSlidesPreviewUpdate() {
    if (slidesPreviewTimer) clearTimeout(slidesPreviewTimer);
    slidesPreviewTimer = setTimeout(() => {
      slidesPreviewTimer = 0;
      updateSlidesPreview();
    }, 60);
  }

  function updateSlidesPreview() {
    if (slidesPreviewTimer) { clearTimeout(slidesPreviewTimer); slidesPreviewTimer = 0; }
    const sel = state.selection;
    if (!sel || sel.kind !== "page" || !sel.data || state.revision || !isSlidesPageData(sel.data)) return;
    const host = document.querySelector("[data-slides-preview]");
    if (!host || !host.isConnected) return;
    renderSlidesPreviewPanel(host, editorBlocks(), activeSlideIndexForPage(), sel.data);
  }

  function closeSlidesPlayer(opts: any = {}) {
    if (activeQuizFromSlide) {
      try { activeQuizFromSlide.close(); } catch { /* ignore */ }
      activeQuizFromSlide = null;
    }
    const closePresenter = opts.closePresenter !== false && slidesPresenterActive;
    if (slidesPlayerCleanup) { slidesPlayerCleanup(); slidesPlayerCleanup = null; }
    document.querySelector(".slides-player-overlay")?.remove();
    try {
      if (document.fullscreenElement) {
        const p = document.exitFullscreen?.();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    } catch { /* ignore */ }
    if (closePresenter) {
      slidesPresenterActive = false;
      try { Promise.resolve(api.closeSlidesPresenter?.()).catch(() => {}); } catch { /* ignore */ }
    }
    if (slidesNotesDirty) {
      slidesNotesDirty = false;
      const sel = state.selection;
      if (sel && sel.kind === "page" && sel.data && isSlidesPageData(sel.data)) rerenderMain();
    }
  }

  /** Reuse the already-rendered slide canvas as the outgoing transition layer.
   *  Moving the live DOM avoids cloning/re-rendering images, drawings and inline
   *  databases; it is removed as soon as the transition finishes. */
  function detachSlideTransitionCanvas(source: any, rect: any) {
    const ghost = source;
    ghost.classList.remove("slide-content-enter", "slide-transition-active");
    ghost.classList.add("slide-zoom-ghost", "slide-transition-ghost");
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.position = "fixed";
    ghost.style.left = `${rect.left}px`;
    ghost.style.top = `${rect.top}px`;
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.transformOrigin = "center center";
    ghost.style.pointerEvents = "none";
    ghost.style.zIndex = "1";
    for (const media of ghost.querySelectorAll("video, audio")) media.removeAttribute("controls");
    return ghost;
  }

  /** Route a navigation command received from the presenter (second screen) window. */
  function handleSlidesPresenterCommand(cmd: any) {
    const player = activeSlidesPlayer;
    if (!player || !cmd || typeof cmd !== "object") return;
    const type = String(cmd.type || "");
    if (type === "next") player.next();
    else if (type === "prev") player.prev();
    else if (type === "first") player.first();
    else if (type === "last") player.last();
    else if (type === "goto") player.goto(cmd.index);
    else if (type === "close") player.close();
    else if (type === "notes") {
      const idx = Math.trunc(Number(cmd.index));
      if (!Number.isFinite(idx)) return;
      const sel = state.selection;
      if (!sel || sel.kind !== "page" || !sel.data || !isSlidesPageData(sel.data) || currentReadonly()) return;
      if (cmd.pageId && cmd.pageId !== sel.id) return;
      const notes = typeof cmd.notes === "string" ? cmd.notes : "";
      setSlideSpeakerNotes(idx, notes);
      const input: any = document.querySelector(`.slide-section[data-slide-index="${idx}"] .slide-speaker-notes-input`);
      if (input && document.activeElement !== input) input.value = notes;
      slidesNotesDirty = true;
    }
  }

  /** Open the presenter view on the second screen (or a floating window when
   *  there is only one display), then start the slide presentation synchronized
   *  with it. */
  async function openSlidesSecondScreen(pageData: any, blocks: any, startIndex: any = 0) {
    if (!api.openSlidesPresenter) { showToast("Second screen is unavailable"); return; }
    const pageId = pageData?.id || (state.selection.kind === "page" ? state.selection.id : "");
    let res = null;
    try { res = await api.openSlidesPresenter({ pageId, title: pageData?.title || "Slides" }); } catch (e: any) { res = { ok: false, error: String((e && e.message) || e) }; }
    if (!res || !res.ok) { showToast(`Could not open second screen: ${(res && res.error) || "unavailable"}`); return; }
    slidesPresenterActive = true;
    openSlidesPlayer(pageData, blocks, startIndex, { fullscreen: !!res.secondScreen, presenter: true });
    showToast(res.secondScreen ? "Presenter view opened on the second screen" : "Presenter view opened");
  }

  /** Open a quiz page on top of the active slide presentation without leaving
   *  the slides player. The slides overlay stays mounted underneath, is hidden
   *  from interaction, and the quiz player is given a callback that returns to
   *  the same slide when it closes. */
  async function openQuizPlayerFromSlide(quizId: any, opts: any = {}) {
    if (!quizId) return false;
    if (activeQuizFromSlide) {
      activeQuizFromSlide.close();
      activeQuizFromSlide = null;
    }
    if (typeof openQuizPlayer !== "function") {
      showToast("Quiz player is unavailable");
      return false;
    }
    const slidesOverlay = document.querySelector(".slides-player-overlay");
    let pageData = null;
    let blocks: any[] = [];
    try {
      const r: any = await api.request?.("page", { id: quizId });
      if (r?.ok && r.result) {
        pageData = r.result;
        blocks = Array.isArray(r.result.blocks) ? r.result.blocks : [];
      }
    } catch { /* ignore */ }
    if (!pageData) {
      const entry = (state.elements || []).find((x: any) => x.id === quizId);
      if (!entry || entry.kind !== "page") { showToast("Quiz page not found"); return false; }
      pageData = { id: quizId, title: entry.title || "Quiz", properties: { page_type: "quiz" }, blocks: [] };
      try {
        const r: any = await api.request?.("page", { id: quizId });
        if (r?.ok && r.result) { pageData = r.result; blocks = Array.isArray(r.result.blocks) ? r.result.blocks : []; }
      } catch { /* ignore */ }
    }
    const props = pageData?.properties || {};
    if (String(props.page_type || "").trim() !== "quiz") {
      showToast("That page is not a quiz");
      return false;
    }
    if (!slidesOverlay) {
      await openQuizPlayer(pageData, blocks, opts);
      return true;
    }
    slidesOverlay.classList.add("quiz-active");
    slidesOverlay.setAttribute("aria-hidden", "true");
    const resume = () => {
      slidesOverlay.classList.remove("quiz-active");
      slidesOverlay.removeAttribute("aria-hidden");
      try { (slidesOverlay as any).focus?.({ preventScroll: true }); } catch { /* ignore */ }
      activeQuizFromSlide = null;
    };
    let closeQuiz: (() => void) | null = null;
    let resumeOnCleanup = true;
    const bridge = {
      overlay: slidesOverlay,
      quizFromSlide: true,
      close: () => {
        resumeOnCleanup = false;
        try { closeQuiz?.(); } catch { /* ignore */ }
        try { document.querySelector(".quiz-player-overlay")?.remove(); } catch { /* ignore */ }
        resumeOnCleanup = true;
        try { resume(); } catch { /* ignore */ }
      },
      resume,
      activate: () => { document.querySelector(".quiz-player-overlay")?.classList.add("quiz-over-slides"); },
    };
    activeQuizFromSlide = bridge;
    try {
      const result: any = await openQuizPlayer(pageData, blocks, {
        ...opts,
        fromSlide: true,
        returnToSlide: {
          activate: bridge.activate,
          resume: () => { if (!resumeOnCleanup) return; if (activeQuizFromSlide === bridge) bridge.resume(); else resume(); },
        },
      });
      const closeFn = typeof result === "function" ? result : result?.close || result?.cleanup;
      if (typeof closeFn === "function") closeQuiz = closeFn;
      else if (!result) { if (activeQuizFromSlide === bridge) resume(); return false; }
    } catch (e: any) {
      if (activeQuizFromSlide === bridge) resume();
      showToast(String((e && e.message) || e || "Could not open quiz"));
      return false;
    }
    return true;
  }

  /** Fullscreen slides player: arrows/space/click advance steps then slides,
   *  right-click back, transition animations, hideable controls (H), full-screen
   *  zooming overview and Esc to exit. */
  function openSlidesPlayer(pageData: any, blocks: any, startIndex: any = 0, opts: any = {}) {
    closeSlidesPlayer({ closePresenter: opts.presenter ? false : true });
    const slides = splitSlides(blocks);
    if (!slides.length) return;
    const pageId = pageData?.id || (state.selection.kind === "page" ? state.selection.id : "");
    const pageDefaultTransition = pageData?.properties?.slide_transition || DEFAULT_SLIDE_TRANSITION;
    let slideshowTheme = resolveSlideshowTheme(pageData?.properties?.slide_theme, state.theme, state.fontOptions);
    let slideThemeOpts = slideshowTheme.locked ? { themeVars: slideshowTheme.vars, themeLock: slideshowTheme.id } : {};
    const refreshSlideshowTheme = () => {
      slideshowTheme = resolveSlideshowTheme(pageData?.properties?.slide_theme, state.theme, state.fontOptions);
      slideThemeOpts = slideshowTheme.locked ? { themeVars: slideshowTheme.vars, themeLock: slideshowTheme.id } : {};
    };
    let index = Math.max(0, Math.min(slides.length - 1, Math.trunc(Number(startIndex)) || 0));
    let stepIndex = 0;
    let overviewOpen = false;
    let overviewAnimating = false;
    let transitionAnimating = false;
    let controlsHidden = false;
    let playerClosed = false;
    let pendingPlayerRefresh = false;
    const reduceMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ZOOM_MS = 340;
    const TRANSITION_MS = 520;
    const pageTitle = pageData?.title || "Slides";
    /** Choreograph slide content in after a slide change: headline, body,
     *  list rows and cards rise in with a short stagger. Steps keep their own
     *  reveal animation, and reduced motion skips all of it. */
    const playSlideEntrance = (canvas: any, direction = 1) => {
      if (reduceMotion || !canvas || typeof canvas.animate !== "function") return;
      const inner = canvas.querySelector(".slide-canvas-inner");
      if (!inner) return;
      canvas.classList.add("slide-content-enter");
      // Animate only the few direct content groups: nested list rows/cards stay
      // on their parent's compositor layer instead of creating a dozen layers.
      const items = [...inner.children]
        .filter((node: any) => !node.classList.contains("slide-step-future") && !node.classList.contains("slide-step-enter"))
        .slice(0, 8);
      const dx = direction >= 0 ? 24 : -24;
      items.forEach((node: any, i: any) => {
        if (!node.isConnected) return;
        try {
          const anim = node.animate([
            { opacity: 0, transform: `translate3d(${dx}px, 18px, 0) scale(.985)` },
            { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
          ], { duration: 400, delay: 40 + i * 30, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "both" });
          if (anim.finished && typeof anim.finished.then === "function") {
            anim.finished.then(() => { try { anim.cancel(); } catch { /* ignore */ } }).catch(() => {});
          }
        } catch { /* ignore */ }
      });
    };
    const overlay = el("div", {
      class: `slides-player-overlay${opts.presenter ? " presenter-mode" : ""}`, role: "dialog", "aria-modal": "true",
      "aria-label": `Slides: ${pageTitle}`, tabindex: "0",
    });
    if (slideshowTheme.locked) {
      overlay.setAttribute("data-slide-theme-lock", slideshowTheme.id);
      for (const [k, v] of Object.entries(slideshowTheme.vars)) if (k.startsWith("--")) overlay.style.setProperty(k, v);
    }
    const stage = el("div", { class: "slides-player-stage" });
    const counter = el("span", { class: "slides-player-counter", "aria-live": "polite" });
    const overviewGrid = el("div", { class: "slides-player-overview-grid" });
    let gridBtn: any = null;
    const alive = () => !playerClosed && overlay.isConnected;
    const currentSlide = () => slides[index] || { blocks: [] };
    const stepsFor = (i: any) => splitSlideSteps(slides[i]?.blocks || []);
    const clampStep = (i: any, step: any) => Math.max(0, Math.min(stepsFor(i).length - 1, Math.trunc(Number(step)) || 0));

    const finishOverviewState = (open: any) => {
      overviewOpen = open;
      overlay.classList.toggle("overview-open", open);
      overview.classList.toggle("open", open);
      overview.setAttribute("aria-hidden", open ? "false" : "true");
      gridBtn?.setAttribute("aria-expanded", open ? "true" : "false");
    };

    const overview = el("div", { class: "slides-player-overview", "aria-hidden": "true" },
      el("div", { class: "slides-player-overview-head" },
        el("div", { class: "slides-player-overview-heading" },
          el("span", { class: "slides-player-overview-title" }, pageTitle),
          el("span", { class: "slides-player-overview-count" }, `${slides.length} slide${slides.length === 1 ? "" : "s"}`),
        ),
        el("button", {
          class: "slides-player-overview-close slides-player-btn mi", type: "button",
          title: "Close overview", "aria-label": "Close overview",
          onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); void closeOverviewWithZoom(); },
        }, "close"),
      ),
      el("div", { class: "slides-player-overview-hint" }, "Choose a slide to present"),
      overviewGrid,
    );

    const thumbRect = (thumb: any) => {
      if (!thumb) return null;
      const can = thumb.querySelector(".slide-canvas") || thumb;
      const r = can.getBoundingClientRect();
      return r && r.width > 0 ? r : thumb.getBoundingClientRect();
    };
    const makeGhost = (blocksForGhost: any, destRect: any, ghostOpts: any = {}) => {
      refreshSlideshowTheme();
      const ghost = renderSlideCanvas(blocksForGhost, { noAutoplay: true, pageId, ...ghostOpts, ...slideThemeOpts });
      ghost.classList.add("slide-zoom-ghost");
      ghost.setAttribute("aria-hidden", "true");
      ghost.style.position = "fixed";
      ghost.style.left = `${destRect.left}px`;
      ghost.style.top = `${destRect.top}px`;
      ghost.style.width = `${destRect.width}px`;
      ghost.style.height = `${destRect.height}px`;
      ghost.style.transformOrigin = "top left";
      ghost.style.pointerEvents = "none";
      ghost.style.zIndex = "8";
      overlay.append(ghost);
      return ghost;
    };
    const animateGhost = (ghost: any, fromRect: any, toRect: any, ms = ZOOM_MS) => {
      if (reduceMotion || typeof ghost.animate !== "function" || !fromRect || !toRect || !fromRect.width || !toRect.width) {
        return Promise.resolve();
      }
      const scale = fromRect.width / toRect.width;
      const dx = fromRect.left - toRect.left;
      const dy = fromRect.top - toRect.top;
      const anim = ghost.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
        { transform: "translate(0px, 0px) scale(1)" },
      ], { duration: ms, easing: "cubic-bezier(.2, .8, .2, 1)", fill: "forwards" });
      try {
        return anim.finished && typeof anim.finished.then === "function" ? anim.finished.catch(() => {}) : Promise.resolve();
      } catch { return Promise.resolve(); }
    };

    let presenterStateRaf = 0;
    let pendingPresenterState = false;
    let preloadedSlide: any = null; // { index, stepIndex, canvas }
    let preloadHandle: any = 0;
    let preloadUsesIdle = false;
    const sendPresenterState = () => {
      if (!slidesPresenterActive) return;
      refreshSlideshowTheme();
      const slide = currentSlide();
      const steps = stepsFor(index);
      const stageCanvas = !transitionAnimating ? stage.querySelector(".slide-canvas") : null;
      const canvas = stageCanvas || renderSlideCanvas(slide.blocks, { pageId, stepLimit: stepIndex, noAutoplay: true, ...slideThemeOpts });
      const nextIdx = index + 1 < slides.length ? index + 1 : null;
      const nextBlocks = nextIdx != null ? (slides[nextIdx]?.blocks || []) : null;
      const nextCanvas = nextBlocks ? renderSlideCanvas(nextBlocks, { pageId, noAutoplay: true, allowQuizLaunch: true, onLaunchQuiz: (id: any) => openQuizPlayerFromSlide(id), ...slideThemeOpts }) : null;
      const nextTitle = nextIdx != null ? (slideOutlineTitle(nextBlocks || []) || `Slide ${nextIdx + 1}`) : "";
      const payload = {
        pageId,
        pageTitle,
        index,
        stepIndex,
        slideCount: slides.length,
        stepCount: steps.length,
        notes: slideNotesFor(slide.blocks),
        notesEditable: !currentReadonly(),
        slideHtml: canvas.outerHTML,
        nextHtml: nextCanvas ? nextCanvas.outerHTML : "",
        nextIndex: nextIdx,
        nextTitle,
        nextNotes: nextBlocks ? slideNotesFor(nextBlocks) : "",
        outline: slides.map((s: any, i: any) => ({ index: i, title: slideOutlineTitle(s.blocks) || `Slide ${i + 1}` })),
        themeVars: slideshowTheme.vars,
      };
      try { Promise.resolve(api.updateSlidesPresenter?.(payload)).catch(() => {}); } catch { /* ignore */ }
    };
    const schedulePresenterState = () => {
      if (!slidesPresenterActive) return;
      if (transitionAnimating || overviewAnimating) { pendingPresenterState = true; return; }
      if (presenterStateRaf) return;
      presenterStateRaf = requestAnimationFrame(() => {
        presenterStateRaf = 0;
        sendPresenterState();
      });
    };
    const cancelPreload = () => {
      if (!preloadHandle) return;
      try {
        if (preloadUsesIdle && typeof cancelIdleCallback === "function") cancelIdleCallback(preloadHandle);
        else clearTimeout(preloadHandle);
      } catch { /* ignore */ }
      preloadHandle = 0;
    };
    const preloadNextSlide = () => {
      if (!alive() || overviewOpen || transitionAnimating) return;
      const nextIndex = index + 1;
      if (nextIndex >= slides.length) return;
      if (preloadedSlide && preloadedSlide.index !== nextIndex) preloadedSlide = null;
      if ((preloadedSlide && preloadedSlide.index === nextIndex) || preloadHandle) return;
      const nextBlocks = slides[nextIndex]?.blocks || [];
      // Async media/database slides load asynchronously and refresh the player;
      // keep preloading to synchronously-renderable slides so it stays invisible.
      if (nextBlocks.some((b: any) => b && (b.type === "inlinedb" || b.type === "drawing"))) return;
      const run = () => {
        preloadHandle = 0;
        if (!alive() || overviewOpen || transitionAnimating || index + 1 !== nextIndex) return;
        if (preloadedSlide && preloadedSlide.index === nextIndex) return;
        refreshSlideshowTheme();
        const canvas = renderSlideCanvas(nextBlocks, { pageId, stepLimit: 0, noAutoplay: true, allowQuizLaunch: true, onLaunchQuiz: (id: any) => openQuizPlayerFromSlide(id), ...slideThemeOpts });
        preloadedSlide = { index: nextIndex, stepIndex: 0, canvas };
      };
      preloadUsesIdle = typeof window.requestIdleCallback === "function";
      preloadHandle = preloadUsesIdle ? window.requestIdleCallback(run, { timeout: 700 }) : setTimeout(run, 80);
    };
    const takePreloadedSlide = (targetIndex: any, targetStep: any) => {
      if (!preloadedSlide || preloadedSlide.index !== targetIndex || preloadedSlide.stepIndex !== targetStep) return null;
      const canvas = preloadedSlide.canvas;
      preloadedSlide = null;
      return canvas;
    };
    const updateCounter = () => {
      const steps = stepsFor(index);
      const totalSteps = steps.length;
      stepIndex = Math.max(0, Math.min(totalSteps - 1, stepIndex));
      counter.textContent = totalSteps > 1
        ? `Slide ${index + 1} / ${slides.length} · Step ${stepIndex + 1} / ${totalSteps}`
        : `${index + 1} / ${slides.length}`;
      schedulePresenterState();
    };

    const draw = (opts: any = {}) => {
      refreshSlideshowTheme();
      const slideBlocks = currentSlide().blocks;
      const steps = splitSlideSteps(slideBlocks);
      stepIndex = Math.max(0, Math.min(steps.length - 1, stepIndex));
      let canvas: any = opts.canvas || null;
      if (canvas && preloadedSlide && preloadedSlide.canvas === canvas) preloadedSlide = null;
      if (canvas) {
        for (const video of canvas.querySelectorAll("video")) {
          video.setAttribute("autoplay", "");
          video.muted = true;
          try { video.play?.()?.catch?.(() => {}); } catch { /* ignore */ }
        }
      } else {
        canvas = renderSlideCanvas(slideBlocks, {
          pageId,
          stepLimit: stepIndex,
          animateSteps: !!opts.animateSteps,
          allowQuizLaunch: true,
          onLaunchQuiz: (id: any) => openQuizPlayerFromSlide(id),
          ...slideThemeOpts,
        });
      }
      stage.replaceChildren(canvas);
      if (opts.enter && !reduceMotion) playSlideEntrance(canvas, opts.direction || 1);
      updateCounter();
      overviewGrid.querySelectorAll(".slides-player-thumb").forEach((b: any, i: any) => b.classList.toggle("active", i === index));
      cancelPreload();
      if (!transitionAnimating) preloadNextSlide();
    };

    /** Reveal/hide step nodes on the current canvas in place. Future steps
     *  already occupy layout space (visibility hidden), so existing text stays
     *  exactly where it was when the next step enters. */
    const updateStepsInPlace = (revealStep: any = null, direction = 0) => {
      const canvas = stage.querySelector(".slide-canvas");
      if (!canvas) { draw(); return; }
      const nodes = [...canvas.querySelectorAll("[data-slide-step]")];
      for (const node of nodes) {
        const s = Number(node.getAttribute("data-slide-step")) || 0;
        const future = s > stepIndex;
        node.classList.toggle("slide-step-future", future);
        if (future) {
          node.setAttribute("aria-hidden", "true");
          node.classList.remove("slide-step-enter");
        } else {
          node.removeAttribute("aria-hidden");
          if (s < stepIndex || direction < 0) node.classList.remove("slide-step-enter");
        }
      }
      if (revealStep != null && direction > 0) {
        const fresh = nodes.filter((n: any) => (Number(n.getAttribute("data-slide-step")) || 0) === revealStep);
        fresh.forEach((node: any, freshIndex: any) => {
          node.classList.remove("slide-step-enter");
          node.style.setProperty("--slide-step-i", String(freshIndex));
          void node.offsetWidth;
          node.classList.add("slide-step-enter");
          if (node.tagName === "VIDEO") { try { node.play?.()?.catch?.(() => {}); } catch { /* ignore */ } }
        });
      } else {
        for (const node of nodes) {
          node.classList.remove("slide-step-enter");
          node.style.removeProperty("--slide-step-i");
        }
      }
      updateCounter();
    };

    const drawOverview = () => {
      overviewGrid.replaceChildren(...slides.map((slide: any, i: any) => el("button", {
        class: `slides-player-thumb${i === index ? " active" : ""}`, type: "button",
        title: `Slide ${i + 1}`, "aria-label": `Go to slide ${i + 1}`,
        style: `--thumb-i:${Math.min(i, 12)}`,
        onclick: (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          selectSlideFromOverview(i);
        },
      },
        el("span", { class: "slides-player-thumb-num" }, String(i + 1)),
        renderSlideCanvas(slide.blocks, { thumbnail: true, pageId, ...slideThemeOpts }),
      )));
    };

    const refreshPlayerSlides = () => {
      if (!alive()) return;
      if (overviewAnimating || transitionAnimating) { pendingPlayerRefresh = true; return; }
      cancelPreload();
      preloadedSlide = null;
      const currentCanvas = stage.querySelector(".slide-canvas");
      const wasHidden = !!(currentCanvas && currentCanvas.style.visibility === "hidden");
      draw();
      if (wasHidden) {
        const nextCanvas = stage.querySelector(".slide-canvas");
        if (nextCanvas) nextCanvas.style.visibility = "hidden";
      }
      if (overviewOpen) drawOverview();
    };
    const flushPlayerRefresh = () => {
      if (!pendingPlayerRefresh) return;
      pendingPlayerRefresh = false;
      refreshPlayerSlides();
    };
    slidesPlayerRefresh = refreshPlayerSlides;

    // ---- Slide-to-slide transitions (incoming slide's transition setting) ----
    let activeTransitionFinish: any = null;
    const finishActiveTransition = () => {
      if (activeTransitionFinish) activeTransitionFinish();
    };
    const goToSlide = (nextIndex: any, nextStep: any, direction = 1) => {
      if (!alive() || overviewOpen) return;
      finishActiveTransition();
      const fromIndex = index;
      const targetIndex = ((Math.trunc(Number(nextIndex)) % slides.length) + slides.length) % slides.length;
      if (targetIndex === fromIndex) {
        stepIndex = clampStep(targetIndex, nextStep);
        draw();
        return;
      }
      const targetBlocks = slides[targetIndex]?.blocks || [];
      const transition: any = resolveSlideTransition(targetBlocks, pageDefaultTransition);
      const oldCanvas = stage.querySelector(".slide-canvas");
      const targetStep = clampStep(targetIndex, nextStep);
      const cachedCanvas = takePreloadedSlide(targetIndex, targetStep);
      const drawTarget = (enter: any) => {
        index = targetIndex;
        stepIndex = targetStep;
        draw({ enter, direction, canvas: cachedCanvas });
      };
      if (reduceMotion || transition === "none" || !oldCanvas || typeof oldCanvas.animate !== "function") {
        drawTarget(!reduceMotion && transition !== "none");
        return;
      }
      const rect = oldCanvas.getBoundingClientRect();
      if (!rect || !rect.width || !rect.height) {
        drawTarget(!reduceMotion && transition !== "none");
        return;
      }
      const ghost = detachSlideTransitionCanvas(oldCanvas, rect);
      overlay.append(ghost);
      transitionAnimating = true;
      drawTarget(true);
      const newCanvas = stage.querySelector(".slide-canvas");
      if (!newCanvas || typeof newCanvas.animate !== "function") {
        ghost.remove();
        transitionAnimating = false;
        return;
      }
      newCanvas.classList.add("slide-transition-active");
      let finished = false;
      const anims: any[] = [];
      const done = () => {
        if (finished) return;
        finished = true;
        for (const a of anims) { try { a.cancel(); } catch { /* ignore */ } }
        ghost.remove();
        if (newCanvas.isConnected) {
          newCanvas.classList.remove("slide-transition-active");
          newCanvas.style.opacity = "";
          newCanvas.style.transform = "";
          newCanvas.style.filter = "";
          newCanvas.style.clipPath = "";
          newCanvas.style.boxShadow = "";
        }
        transitionAnimating = false;
        if (activeTransitionFinish === done) activeTransitionFinish = null;
        if (alive()) {
          if (pendingPresenterState) { pendingPresenterState = false; schedulePresenterState(); }
          preloadNextSlide();
          flushPlayerRefresh();
        }
      };
      activeTransitionFinish = done;
      const ease = "cubic-bezier(.2, .85, .25, 1)";
      const OUT_MS = 240;
      const IN_MS = 340;
      const dir = direction >= 0 ? 1 : -1;
      const w = rect.width;
      const add = (target: any, frames: any, options: any) => {
        if (!target || typeof target.animate !== "function") return;
        anims.push(target.animate(frames, { fill: "forwards", ...options }));
      };
      try {
        if (transition === "fade") {
          add(ghost, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.03)" }], { duration: OUT_MS, easing: ease });
          add(newCanvas, [{ opacity: 0, transform: "scale(.985)" }, { opacity: 1, transform: "scale(1)" }], { duration: IN_MS, easing: ease });
        } else if (transition === "zoom") {
          add(ghost, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.12)" }], { duration: OUT_MS, easing: ease });
          add(newCanvas, [{ opacity: 0, transform: "scale(.84)" }, { opacity: 1, transform: "scale(1)" }], { duration: IN_MS, easing: ease });
        } else if (transition === "push") {
          add(ghost, [{ transform: "translate3d(0,0,0) scale(1)", opacity: 1 }, { transform: `translate3d(${-dir * w}px, 0, 0) scale(.98)`, opacity: 0 }], { duration: OUT_MS, easing: ease });
          add(newCanvas, [{ transform: `translate3d(${dir * w}px, 0, 0) scale(.98)`, opacity: .92 }, { transform: "translate3d(0,0,0) scale(1)", opacity: 1 }], { duration: IN_MS, easing: ease });
        } else if (transition === "cover") {
          add(ghost, [{ transform: "scale(1) translateX(0)", opacity: 1 }, { transform: `scale(.94) translateX(${-dir * 5}%)`, opacity: 0 }], { duration: OUT_MS, easing: ease });
          add(newCanvas, [{ transform: `translate3d(${dir * w}px, 0, 0) scale(1.01)`, opacity: 1 }, { transform: "translate3d(0,0,0) scale(1)", opacity: 1 }], { duration: IN_MS, easing: ease });
        } else if (transition === "flip") {
          add(ghost, [{ transform: "perspective(1800px) rotateY(0deg) translateZ(0)", opacity: 1 }, { transform: `perspective(1800px) rotateY(${-dir * 90}deg) translateZ(-80px)`, opacity: 0 }], { duration: OUT_MS, easing: ease });
          add(newCanvas, [{ transform: `perspective(1800px) rotateY(${dir * 90}deg) translateZ(-80px)`, opacity: .1 }, { transform: "perspective(1800px) rotateY(0deg) translateZ(0)", opacity: 1 }], { duration: IN_MS, easing: ease });
        } else if (transition === "blur") {
          add(ghost, [{ opacity: 1, transform: "scale(1)", filter: "blur(0px)" }, { opacity: 0, transform: "scale(1.04)", filter: "blur(10px)" }], { duration: OUT_MS, easing: ease });
          add(newCanvas, [{ opacity: 0, transform: "scale(.97)", filter: "blur(10px)" }, { opacity: 1, transform: "scale(1)", filter: "blur(0px)" }], { duration: IN_MS, easing: ease });
        } else if (transition === "rise") {
          add(ghost, [{ opacity: 1, transform: "translate3d(0,0,0) scale(1)" }, { opacity: 0, transform: `translate3d(0, ${-dir * 8}%, 0) scale(.98)` }], { duration: OUT_MS, easing: ease });
          add(newCanvas, [{ opacity: 0, transform: `translate3d(0, ${dir * 10}%, 0) scale(.98)` }, { opacity: 1, transform: "translate3d(0,0,0) scale(1)" }], { duration: IN_MS, easing: ease });
        } else if (transition === "wipe") {
          add(ghost, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.985)" }], { duration: OUT_MS, easing: ease });
          add(newCanvas, [{ clipPath: dir >= 0 ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)", opacity: 1, transform: "scale(1.01)" }, { clipPath: "inset(0 0 0 0)", opacity: 1, transform: "scale(1)" }], { duration: IN_MS, easing: ease });
        } else {
          add(ghost, [{ transform: "translate3d(0,0,0) scale(1)", opacity: 1 }, { transform: `translate3d(${-dir * w * .85}px, 0, 0) scale(.96)`, opacity: 0 }], { duration: OUT_MS, easing: ease });
          add(newCanvas, [{ transform: `translate3d(${dir * w}px, 0, 0) scale(.97)`, opacity: .35 }, { transform: "translate3d(0,0,0) scale(1)", opacity: 1 }], { duration: IN_MS, easing: ease });
        }
      } catch {
        done();
        return;
      }
      Promise.all(anims.map((a: any) => (a.finished && typeof a.finished.then === "function" ? a.finished.catch(() => {}) : Promise.resolve())))
        .then(done);
    };

    const openOverview = () => {
      if (!alive() || overviewOpen || overviewAnimating) return;
      finishActiveTransition();
      finishOverviewState(true);
      drawOverview();
      const activeThumb = overviewGrid.querySelector(".slides-player-thumb.active");
      const stageCanvas = stage.querySelector(".slide-canvas");
      const fromRect = stageCanvas?.getBoundingClientRect();
      const toRect = thumbRect(activeThumb);
      if (reduceMotion || !stageCanvas || !fromRect || !toRect || !fromRect.width || !toRect.width) return;
      stageCanvas.style.visibility = "hidden";
      overviewAnimating = true;
      const ghost = makeGhost(currentSlide().blocks, toRect, { stepLimit: stepIndex });
      animateGhost(ghost, fromRect, toRect).then(() => {
        ghost.remove();
        overviewAnimating = false;
        if (!alive()) return;
        flushPlayerRefresh();
      });
    };

    const closeOverviewWithZoom = () => {
      if (!alive() || !overviewOpen || overviewAnimating) return Promise.resolve();
      const activeThumb = overviewGrid.querySelector(".slides-player-thumb.active");
      const stageCanvas = stage.querySelector(".slide-canvas");
      const fromRect = thumbRect(activeThumb);
      const toRect = stageCanvas?.getBoundingClientRect();
      finishOverviewState(false);
      if (reduceMotion || !stageCanvas || !fromRect || !toRect || !fromRect.width || !toRect.width) {
        if (stageCanvas) stageCanvas.style.visibility = "";
        return Promise.resolve();
      }
      overviewAnimating = true;
      const ghost = makeGhost(currentSlide().blocks, toRect, { stepLimit: stepIndex });
      return animateGhost(ghost, fromRect, toRect).then(() => {
        ghost.remove();
        overviewAnimating = false;
        if (!alive()) return;
        if (stageCanvas.isConnected) stageCanvas.style.visibility = "";
        flushPlayerRefresh();
      });
    };

    const selectSlideFromOverview = (nextIndex: any) => {
      if (!alive() || !overviewOpen || overviewAnimating) return;
      if (nextIndex === index) { void closeOverviewWithZoom(); return; }
      const thumb = overviewGrid.querySelectorAll(".slides-player-thumb")[nextIndex];
      const stageCanvas = stage.querySelector(".slide-canvas");
      const fromRect = thumbRect(thumb);
      const toRect = stageCanvas?.getBoundingClientRect();
      finishOverviewState(false);
      if (reduceMotion || !stageCanvas || !fromRect || !toRect || !fromRect.width || !toRect.width) {
        index = nextIndex;
        stepIndex = 0;
        draw();
        return;
      }
      stageCanvas.style.visibility = "hidden";
      overviewAnimating = true;
      const ghost = makeGhost(slides[nextIndex]?.blocks || [], toRect, { stepLimit: 0 });
      animateGhost(ghost, fromRect, toRect).then(() => {
        ghost.remove();
        overviewAnimating = false;
        if (!alive()) return;
        index = nextIndex;
        stepIndex = 0;
        draw();
        flushPlayerRefresh();
      });
    };

    const toggleOverview = (open = !overviewOpen) => {
      if (!alive() || overviewAnimating) return;
      if (open) openOverview();
      else void closeOverviewWithZoom();
    };
    const next = () => {
      if (!alive() || overviewOpen) return;
      finishActiveTransition();
      const steps = stepsFor(index);
      if (stepIndex < steps.length - 1) {
        stepIndex++;
        updateStepsInPlace(stepIndex, 1);
        return;
      }
      goToSlide(index + 1, 0, 1);
    };
    const prev = () => {
      if (!alive() || overviewOpen) return;
      finishActiveTransition();
      if (stepIndex > 0) {
        stepIndex--;
        updateStepsInPlace(null, -1);
        return;
      }
      const prevIndex = (index - 1 + slides.length) % slides.length;
      goToSlide(prevIndex, stepsFor(prevIndex).length - 1, -1);
    };

    const setControlsHidden = (hidden: any) => {
      controlsHidden = !!hidden;
      overlay.classList.toggle("controls-hidden", controlsHidden);
    };
    const iconBtn = (icon: any, label: any, fn: any, extra = "") => el("button", {
      class: `slides-player-btn mi${extra ? ` ${extra}` : ""}`, type: "button", title: label, "aria-label": label,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); fn(); },
    }, icon);
    gridBtn = el("button", {
      class: "slides-player-btn slides-player-overview-btn mi", type: "button", title: "All slides", "aria-label": "All slides",
      "aria-expanded": "false",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); toggleOverview(); },
    }, "layout_grid");
    const hideBtn = el("button", {
      class: "slides-player-btn slides-player-hide-controls mi", type: "button",
      title: "Hide controls (H)", "aria-label": "Hide controls (H)",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); setControlsHidden(true); },
    }, "visibility_off");
    const controls = el("div", { class: "slides-player-controls" },
      iconBtn("chevron_left", "Previous slide", prev),
      counter,
      iconBtn("chevron_right", "Next slide", next),
      el("span", { class: "slides-player-spacer" }),
      hideBtn,
      iconBtn("close", "Exit slides (Esc)", () => closeSlidesPlayer(), "slides-player-exit"),
    );
    overlay.append(stage, controls, gridBtn, overview);
    stage.addEventListener("click", (e: any) => {
      if (overviewOpen) return;
      if (e.target.closest?.("button, a, video, audio")) return;
      next();
    });
    stage.addEventListener("contextmenu", (e: any) => { e.preventDefault(); if (!overviewOpen) prev(); });
    overlay.addEventListener("mousemove", (e: any) => {
      if (!controlsHidden || overviewOpen) return;
      if (e.clientY >= window.innerHeight - 90) setControlsHidden(false);
    });
    const onKey = (e: any) => {
      if (activeQuizFromSlide && activeQuizFromSlide.overlay === overlay) return;
      const key = e.key;
      if (key === "Escape") { e.preventDefault(); e.stopPropagation(); closeSlidesPlayer(); return; }
      if (key === "ArrowRight" || key === "ArrowDown" || key === " " || key === "PageDown") {
        e.preventDefault(); e.stopPropagation();
        if (!overviewOpen) next();
        return;
      }
      if (key === "ArrowLeft" || key === "ArrowUp" || key === "PageUp") {
        e.preventDefault(); e.stopPropagation();
        if (!overviewOpen) prev();
        return;
      }
      if (key === "Home") { e.preventDefault(); e.stopPropagation(); if (!overviewOpen) goToSlide(0, 0, -1); return; }
      if (key === "End") {
        e.preventDefault(); e.stopPropagation();
        if (!overviewOpen) goToSlide(slides.length - 1, stepsFor(slides.length - 1).length - 1, 1);
        return;
      }
      if (String(key).toLowerCase() === "g") { e.preventDefault(); e.stopPropagation(); toggleOverview(); return; }
      if (String(key).toLowerCase() === "h") {
        e.preventDefault(); e.stopPropagation();
        if (!overviewOpen) setControlsHidden(!controlsHidden);
      }
    };
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
    const playerBridge = {
      next: () => { if (overviewOpen) { void closeOverviewWithZoom(); return; } next(); },
      prev: () => { if (overviewOpen) { void closeOverviewWithZoom(); return; } prev(); },
      first: () => { if (overviewOpen) { finishOverviewState(false); } goToSlide(0, 0, -1); },
      last: () => { if (overviewOpen) { finishOverviewState(false); } goToSlide(slides.length - 1, stepsFor(slides.length - 1).length - 1, 1); },
      goto: (slideIndex: any) => {
        const idx = Math.max(0, Math.min(slides.length - 1, Math.trunc(Number(slideIndex)) || 0));
        if (overviewOpen) { finishOverviewState(false); }
        if (idx === index) { stepIndex = 0; draw(); }
        else goToSlide(idx, 0, idx >= index ? 1 : -1);
      },
      close: () => closeSlidesPlayer(),
      notify: sendPresenterState,
    };
    activeSlidesPlayer = playerBridge;
    slidesPlayerCleanup = () => {
      playerClosed = true;
      if (presenterStateRaf) { cancelAnimationFrame(presenterStateRaf); presenterStateRaf = 0; }
      cancelPreload();
      preloadedSlide = null;
      pendingPresenterState = false;
      finishActiveTransition();
      if (slidesPlayerRefresh === refreshPlayerSlides) slidesPlayerRefresh = null;
      if (activeSlidesPlayer === playerBridge) activeSlidesPlayer = null;
      document.removeEventListener("keydown", onKey, true);
    };
    draw({ enter: !reduceMotion, direction: 1 });
    drawOverview();
    overlay.focus?.();
    if (opts.fullscreen !== false) {
      try {
        const p = overlay.requestFullscreen?.();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } catch { /* fullscreen API is best-effort */ }
    }
  }

  return {
    refreshSlideDrawingViews, refreshSlideInlineViews, slideInlineNode, renderSlideListGroup,
    renderSlideImageBlock, renderSlideTableBlock, renderSlideInlineDatabase, renderSlideGroup,
    slideThemeOptsForPage, renderSlideCanvas, activeSlideIndexForPage, closeSlideSettingsPopover,
    closeSlideHelpPopover, openSlideHelpPopover,
    patchSlideSettings, setSlideSpeakerNotes, pickSlideBackgroundImage, slideLayoutMini,
    positionSlidesSettingsPopover, openSlideSettingsPopover, renderSlidesPreviewPanel,
    scheduleSlidesPreviewUpdate, updateSlidesPreview, closeSlidesPlayer, detachSlideTransitionCanvas,
    handleSlidesPresenterCommand, openSlidesSecondScreen, openSlidesPlayer, openQuizPlayerFromSlide,
    notifySlidesPlayer: () => { try { activeSlidesPlayer?.notify?.(); } catch { /* ignore */ } },
    handleSlidesPresenterClosed: () => {
      slidesPresenterActive = false;
      if (slidesPlayerCleanup) closeSlidesPlayer({ closePresenter: false });
    },
  };
}
