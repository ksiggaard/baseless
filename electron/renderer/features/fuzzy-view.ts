// Fuzzy finder (Ctrl/Cmd+P): search results, keyboard navigation, preview pane
// and create-page fallback. Pure fuzzy/drawing/property models are imported;
// DOM, state, API and app callbacks are injected via createFuzzyFeature(ctx).
import { rankResults, highlightMatchSegments, orderEmptyHits } from "../fuzzy.js";
import type { FuzzyHit } from "../fuzzy.js";
import { parseDrawingBlock, normalizeDrawingRef, drawingRefKey } from "../drawing-model.js";
import { renderDrawingSvg } from "../drawing-svg.js";
import { DRAWING_DEFAULT_VIEW } from "../drawing-view.js";
import { parseLinkLine } from "../link-block.js";
import { splitSlides, slideLayoutFor, slideSettingsFor, isSlideSettingsBlock } from "../slides-model.js";
import { parseQuizPage, renderQuizPromptHtml, quizAnswerExpectation, formatDateAnswer, quizAskType } from "../quiz-model.js";
import { parseImageLine } from "../image-block.js";
import { isTitleColumnDef } from "../filter-model.js";
import { PROPERTY_TYPES, optionColorMap } from "../properties-model.js";
import { breadcrumbChain } from "../view-chrome.js";
import { formatShortcut } from "../workspace-ui.js";
import type { ElBuilder, IconRenderer } from "./types.js";

export interface FuzzyOptions {
  query?: string;
  openInNewTab?: boolean;
}

interface FuzzyState {
  overlay: any;
  panel: any;
  input: any;
  listEl: any;
  previewEl: any;
  statusEl: any;
  results: FuzzyHit[];
  selected: number;
  seq: number;
  previewSeq: number;
  query: string;
  searchTimer: any;
  previewTimer: any;
  openInNewTab: boolean;
  previewCache: Map<string, { ok: boolean; data?: any }>;
  previewPrefetch: Set<string>;
  searchCache: Map<string, FuzzyHit[]>;
  previousFocus: any;
  appRoot: any;
  appRootHadInert: boolean;
}

export interface FuzzyContext {
  el: ElBuilder;
  renderIconEl: IconRenderer;
  defaultTypeIcon: (kind: string, extraClass?: string) => any;
  state: {
    elements?: any[];
    library?: { elements?: any[] };
    recentElements?: any[];
    drawingRefs: Record<string, any>;
  };
  api: {
    request(cmd: string, args?: Record<string, unknown>): Promise<any>;
    openWindow?: (kind: string, id: string) => void;
  };
  showToast: (message: string) => void;
  openElement: (kind: string, id: string, opts?: { newTab?: boolean }) => Promise<unknown>;
  reload: () => Promise<unknown>;
  platform: string;
  renderInlineHtml: (text: string) => string;
  drawingHighlightPalette: () => any;
  drawingLinkResolver: () => any;
  loadDrawingRef: (ref: any) => Promise<unknown>;
  propertyPill: (label: string, color?: any) => any;
  attachmentUrl: (rel: string) => string;
}

export function createFuzzyFeature(ctx: FuzzyContext) {
  const {
    el, renderIconEl, defaultTypeIcon, state, api, showToast, openElement, reload,
    platform, renderInlineHtml, drawingHighlightPalette, drawingLinkResolver,
    loadDrawingRef, propertyPill, attachmentUrl,
  } = ctx;
  // ---- Fuzzy finder (Ctrl/Cmd+P): search + preview ---------------------------
  let fuzzy: FuzzyState | null = null; // { overlay, input, listEl, previewEl, results, selected, seq, previewSeq, ... }
  
  function closeFuzzyFinder(opts: { restoreFocus?: boolean } = {}): void {
    if (!fuzzy) return;
    const previousFocus = fuzzy.previousFocus;
    const appRoot = fuzzy.appRoot;
    clearTimeout(fuzzy.searchTimer);
    clearTimeout(fuzzy.previewTimer);
    fuzzy.overlay.remove();
    if (appRoot && !fuzzy.appRootHadInert) appRoot.removeAttribute("inert");
    fuzzy = null;
    if (opts.restoreFocus !== false && previousFocus && previousFocus.isConnected) {
      try { previousFocus.focus({ preventScroll: true }); } catch { try { previousFocus.focus(); } catch { /* ignore */ } }
    }
  }
  
  function fuzzyElementHit(e: any): FuzzyHit {
    return { kind: e.kind, id: e.id, title: e.title || "", icon: e.icon || null, icon_image: e.icon_image || null, icon_color: e.icon_color || null, path: e.path || null, snippet: "", score: 0, favorite: !!e.favorite };
  }
  
  /** Title with matched character positions wrapped in <mark>. */
  function fuzzyHighlightedTitle(title: unknown, positions?: number[]): any[] {
    const text = String(title || "");
    const set = new Set(positions || []);
    if (!set.size) return [text];
    const out = [];
    let buf = "";
    let inMark = false;
    for (let i = 0; i < text.length; i++) {
      const m = set.has(i);
      if (m !== inMark) {
        if (buf) out.push(inMark ? el("mark", { class: "fuzzy-mark" }, buf) : buf);
        buf = "";
        inMark = m;
      }
      buf += text[i];
    }
    if (buf) out.push(inMark ? el("mark", { class: "fuzzy-mark" }, buf) : buf);
    return out;
  }
  
  function fuzzySubtitleNodes(hit: FuzzyHit): any[] {
    // Row pages: show the database they belong to, then the matched property/content.
    const head = hit.parent_title ? `${hit.parent_title} › ` : "";
    if (hit.snippet) {
      const query = fuzzy ? fuzzy.query : "";
      return [head, ...highlightMatchSegments(hit.snippet, query).map((seg) =>
        seg.match ? el("mark", { class: "fuzzy-mark" }, seg.text) : seg.text)];
    }
    if (hit.parent_title) return [`${hit.parent_title} › Page`];
    const chain = breadcrumbChain(state.elements || [], hit.kind, hit.id);
    if (chain.length > 1) return [chain.slice(0, -1).map((c) => c.title || "Untitled").join(" › ")];
    return [hit.kind === "database" ? "Database" : "Page"];
  }
  
  function updateFuzzyActive() {
    if (!fuzzy) return;
    const f = fuzzy;
    const rows = f.listEl.querySelectorAll(".fuzzy-item");
    rows.forEach((row: any, idx: number) => {
      const active = idx === f.selected;
      row.classList.toggle("active", active);
      row.setAttribute("aria-selected", active ? "true" : "false");
    });
    const activeRow = rows[f.selected];
    if (activeRow) {
      f.input.setAttribute("aria-activedescendant", activeRow.id || "");
      activeRow.scrollIntoView?.({ block: "nearest" });
    } else {
      f.input.removeAttribute("aria-activedescendant");
    }
  }
  
  function updateFuzzyStatus() {
    if (!fuzzy || !fuzzy.statusEl) return;
    const n = fuzzy.results.length;
    if (n) fuzzy.statusEl.textContent = `${n} result${n === 1 ? "" : "s"}`;
    else if (fuzzy.query.trim()) fuzzy.statusEl.textContent = "No results";
    else fuzzy.statusEl.textContent = "No pages yet";
  }
  
  async function fuzzyCreatePageFromQuery(): Promise<void> {
    if (!fuzzy) return;
    const title = String(fuzzy.query || "").trim().slice(0, 120);
    if (!title) return;
    closeFuzzyFinder();
    const r = await api.request("create", { kind: "page", title });
    if (!r || !r.ok) { showToast((r && r.error) || "Could not create page"); return; }
    await reload();
    await openElement("page", r.result.id);
    showToast(`Created page “${title}”`);
  }
  
  function renderFuzzyList(): void {
    if (!fuzzy) return;
    const { listEl, results, selected } = fuzzy;
    if (!results.length) {
      const query = fuzzy.query.trim();
      if (query) {
        const shown = query.length > 60 ? `${query.slice(0, 57)}…` : query;
        listEl.replaceChildren(
          el("div", { class: "fuzzy-empty" }, "No results"),
          el("button", {
            class: "fuzzy-create-btn",
            type: "button",
            onmousedown: (e: any) => { e.preventDefault(); void fuzzyCreatePageFromQuery(); },
            onclick: (e: any) => { if (e.detail === 0) void fuzzyCreatePageFromQuery(); },
          }, `＋ Create page “${shown}”`),
        );
      } else {
        listEl.replaceChildren(el("div", { class: "fuzzy-empty" }, "No pages yet"));
      }
      updateFuzzyStatus();
      updateFuzzyActive();
      return;
    }
    const rows = results.map((hit: FuzzyHit, i: number) => {
      const iconEl = renderIconEl(hit.icon, hit.icon_image, { className: "fuzzy-icon", color: hit.icon_color });
      const row = el("div", {
        id: `fuzzy-option-${i}`,
        class: `fuzzy-item${i === selected ? " active" : ""}`,
        role: "option",
        tabindex: "-1",
        "aria-selected": i === selected ? "true" : "false",
        "data-index": String(i),
        onmousedown: (e: any) => {
          if (e.button === 1) { e.preventDefault(); fuzzyOpen(hit, true); return; }
          if (e.button !== 0) return;
          e.preventDefault();
          fuzzyOpen(hit, fuzzy!.openInNewTab || e.ctrlKey || e.metaKey, e.shiftKey);
        },
      },
        el("span", { class: "fuzzy-item-icon" }, iconEl || defaultTypeIcon(hit.kind, "fuzzy-icon-default")),
        el("span", { class: "fuzzy-item-main" },
          el("span", { class: "fuzzy-item-title" }, ...fuzzyHighlightedTitle(hit.title || hit.id, hit.matchPositions)),
          el("span", { class: "fuzzy-item-sub" }, ...fuzzySubtitleNodes(hit)),
        ),
      );
      return row;
    });
    listEl.replaceChildren(...rows);
    updateFuzzyStatus();
    updateFuzzyActive();
  }
  
  function fuzzySelect(index: number): void {
    if (!fuzzy || !fuzzy.results.length) return;
    const n = fuzzy.results.length;
    fuzzy.selected = ((index % n) + n) % n;
    updateFuzzyActive();
    scheduleFuzzyPreview();
  }
  
  function fuzzyOpen(hit: FuzzyHit, newTab: boolean, newWindow = false): void {
    if (!hit) return;
    closeFuzzyFinder();
    if (newWindow) {
      api.openWindow?.(hit.kind, hit.id);
      return;
    }
    openElement(hit.kind, hit.id, { newTab: !!newTab });
  }
  
  // ---- Preview pane ----
  function renderFuzzyDrawingBlock(b: any): any {
    const wrap = el("div", { class: "fuzzy-pv-drawing" });
    try {
      const parsed = parseDrawingBlock(b.text || "");
      if (!parsed) {
        wrap.append(el("div", { class: "fuzzy-pv-placeholder" }, "Invalid drawing"));
        return wrap;
      }
      let scene = parsed;
      const embedRef = normalizeDrawingRef(parsed.ref);
      if (embedRef) {
        const cached = state.drawingRefs[drawingRefKey(embedRef)];
        if (!cached || cached.loading) {
          if (!cached) void loadDrawingRef(embedRef).then(() => { if (fuzzy) scheduleFuzzyPreview(); });
          wrap.append(el("div", { class: "fuzzy-pv-placeholder" }, "Loading drawing…"));
          return wrap;
        }
        if (cached.error || !cached.scene) {
          wrap.append(el("div", { class: "fuzzy-pv-placeholder" }, cached.error || "Drawing not found"));
          return wrap;
        }
        scene = { ...cached.scene };
        const crop = parsed.crop || cached.scene.crop;
        if (crop) scene.crop = crop;
      }
      if (!Array.isArray(scene.elements) || !scene.elements.length) {
        wrap.append(el("div", { class: "fuzzy-pv-placeholder" }, "Empty drawing"));
        return wrap;
      }
      const view = scene.crop || DRAWING_DEFAULT_VIEW;
      wrap.innerHTML = renderDrawingSvg(scene, {
        view,
        palette: drawingHighlightPalette(),
        background: "transparent",
        ink: "currentColor",
        resolveLink: drawingLinkResolver(),
      });
    } catch {
      wrap.replaceChildren(el("div", { class: "fuzzy-pv-placeholder" }, "Drawing preview unavailable"));
    }
    if (!wrap.childNodes.length) wrap.append(el("div", { class: "fuzzy-pv-placeholder" }, "Drawing"));
    return wrap;
  }
  
  function renderFuzzySlidePreview(d: any): any {
    const all = splitSlides(Array.isArray(d.blocks) ? d.blocks : []);
    if (!all.length) return el("div", { class: "fuzzy-pv-placeholder" }, "Empty slides page");
    const wrap = el("div", { class: "fuzzy-pv-slides" });
    const inlineHtml = (text: any) => { const n = el("span"); n.innerHTML = renderInlineHtml(text || ""); return n; };
    const trim = (text: any, max = 120) => {
      const t = String(text || "").replace(/\s+/g, " ").trim();
      return t.length > max ? `${t.slice(0, max - 1)}…` : t;
    };
    for (const slide of all.slice(0, 4)) {
      const rawBlocks = (slide.blocks || []).filter((b: any) => b && b.type !== "divider" && b.type !== "step" && !isSlideSettingsBlock(b) && !(String(b.type || "").startsWith("h") && String(b.text || "").trim().toLowerCase() === "hej"));
      const settings = slideSettingsFor(rawBlocks);
      const layout = slideLayoutFor(rawBlocks, settings);
      const card = el("div", { class: `fuzzy-pv-slide fuzzy-pv-slide-${layout}` });
      const media: any[] = [];
      const titleBlock = rawBlocks.find((b: any) => /^h[1-4]$/.test(b.type) && b.text);
      const texts = rawBlocks.filter((b: any) => b.type !== titleBlock && b.type !== "image" && b.type !== "video" && b.type !== "code" && b.type !== "drawing");
      for (const b of rawBlocks) {
        if (b.type !== "inlinedb" && b.type !== "table") continue;
        const snippet = String(b.text || "").replace(/^\s*\{[^\n]*/, "").replace(/\s+/g, " ").trim();
        if (snippet) texts.push({ type: "paragraph", text: snippet });
        else if (b.type === "inlinedb") texts.push({ type: "paragraph", text: "Inline database view" });
      }
      const codeBlocks = rawBlocks.filter((b: any) => b.type === "code" && !isSlideSettingsBlock(b));
      for (const b of rawBlocks) {
        if (b.type === "image") {
          const info = parseImageLine(b.text || "");
          if (info) media.push(el("img", { class: "fuzzy-pv-slide-img", src: attachmentUrl(info.path), alt: info.alt || "" }));
        } else if (b.type === "video") {
          media.push(el("div", { class: "fuzzy-pv-slide-media-chip" }, "▶ Video"));
        } else if (b.type === "drawing") {
          media.push(el("div", { class: "fuzzy-pv-slide-media-chip" }, "✎ Drawing"));
        }
      }
      const head = el("div", { class: "fuzzy-pv-slide-head" },
        el("span", { class: "fuzzy-pv-slide-num" }, `Slide ${slide.index + 1} / ${all.length}`),
        el("span", { class: "fuzzy-pv-slide-layout" }, layout.replace(/-/g, " ")),
      );
      card.append(head);
      if (titleBlock) {
        const tag = /^h[1-4]$/.test(titleBlock.type) ? titleBlock.type : "h2";
        const h = el(tag, { class: "fuzzy-pv-slide-title" });
        h.append(inlineHtml(titleBlock.text));
        card.append(h);
      }
      if (media.length) {
        const grid = el("div", { class: `fuzzy-pv-slide-media${media.length > 1 ? " multi" : ""}` }, ...media.slice(0, 4));
        card.append(grid);
      }
      const shownTexts = texts.slice(0, 4);
      if (shownTexts.length) {
        const body = el("div", { class: "fuzzy-pv-slide-body" });
        for (const b of shownTexts) {
          const row = el("div", { class: "fuzzy-pv-slide-line" });
          if (b.type === "bullet" || b.type === "numbered" || b.type === "todo") {
            row.append(el("span", { class: "fuzzy-pv-slide-bullet" }, b.type === "bullet" ? "•" : b.type === "todo" ? (b.checked ? "☑" : "☐") : "–"));
          }
          row.append(inlineHtml(trim(b.text, 160)));
          body.append(row);
        }
        card.append(body);
      }
      const first = codeBlocks[0];
      if (first) {
        const fenceTag = String(first.lang || "code").toLowerCase();
        const isChart = first.lang === "chart" || fenceTag === "chart";
        card.append(el("div", { class: "fuzzy-pv-slide-code" },
          el("span", { class: "fuzzy-pv-slide-code-tag" }, isChart ? "Chart" : first.lang || "Code"),
          el("span", { class: "fuzzy-pv-slide-code-text" }, isChart ? "Chart block" : trim(first.text || "", 80)),
        ));
      }
      if (!titleBlock && !media.length && !shownTexts.length && !codeBlocks.length) card.append(el("div", { class: "fuzzy-pv-placeholder" }, "Empty slide"));
      wrap.append(card);
    }
    if (all.length > 4) wrap.append(el("div", { class: "fuzzy-pv-placeholder" }, `+ ${all.length - 4} more slide${all.length - 4 === 1 ? "" : "s"}`));
    return wrap;
  }

  function renderFuzzyQuizPreview(d: any): any {
    const quiz = parseQuizPage({ properties: d.properties || {}, blocks: d.blocks || [] });
    const wrap = el("div", { class: "fuzzy-pv-quiz" });
    wrap.append(el("div", { class: "fuzzy-pv-quiz-meta" },
      el("span", { class: "fuzzy-pv-quiz-pill" }, `${quiz.questions.length} question${quiz.questions.length === 1 ? "" : "s"}`),
      el("span", { class: "fuzzy-pv-quiz-pill" }, `Default ${quiz.settings.defaultTimeLimit > 0 ? `${quiz.settings.defaultTimeLimit}s` : "no timer"}`),
      quiz.settings.answerDelay > 0 ? el("span", { class: "fuzzy-pv-quiz-pill" }, `Delay ${quiz.settings.answerDelay}s`) : null,
      quiz.errors.length ? el("span", { class: "fuzzy-pv-quiz-pill error" }, `${quiz.errors.length} issue${quiz.errors.length === 1 ? "" : "s"}`) : el("span", { class: "fuzzy-pv-quiz-pill ok" }, "Valid"),
    ));
    if (!quiz.questions.length) {
      wrap.append(el("div", { class: "fuzzy-pv-placeholder" }, "No questions yet"));
      return wrap;
    }
    for (const q of quiz.questions.slice(0, 3)) {
      const expect = quizAnswerExpectation(q);
      if (q.roundStart) {
        wrap.append(el("div", { class: "fuzzy-pv-question fuzzy-pv-round" },
          el("div", { class: "fuzzy-pv-question-head" },
            el("span", { class: "fuzzy-pv-question-num" }, q.roundStart.icon || "🎬"),
            el("span", { class: "fuzzy-pv-question-kind" }, q.roundStart.title || "Round"),
            el("span", { class: "fuzzy-pv-question-points" }, q.roundStart.timeLimit > 0 ? `${q.roundStart.timeLimit}s auto` : "Manual"),
          ),
          q.roundStart.subtitle ? el("div", { class: "fuzzy-pv-question-prompt" }, q.roundStart.subtitle) : null,
        ));
      }
      const ask = quizAskType(q);
      const card = el("div", { class: `fuzzy-pv-question${q.valid ? "" : " invalid"}` });
      if (q.type === "memory") {
        const show = el("div", { class: "fuzzy-pv-question-memory" });
        if (q.showText) { const t = el("div", { class: "fuzzy-pv-question-prompt" }); t.innerHTML = renderQuizPromptHtml(q.showText); show.append(t); }
        if ((q.showMedia || []).length) show.append(el("div", { class: "fuzzy-pv-question-memory-note" }, `👀 show content · ${q.showTime}s`));
        card.append(show);
      }
      const prompt = el("div", { class: "fuzzy-pv-question-prompt" });
      prompt.innerHTML = renderQuizPromptHtml(q.promptText || "Untitled question");
      card.append(
        el("div", { class: "fuzzy-pv-question-head" },
          el("span", { class: "fuzzy-pv-question-num" }, `Q${q.index + 1}`),
          el("span", { class: "fuzzy-pv-question-kind" }, q.type === "memory" ? `👀 Memory → ${ask === "number" ? "Closest number" : ask === "ordering" ? "Put in order" : ask === "date" ? "Pick a date" : ask === "multiple" ? "Multiple answers" : "One answer"}` : ask === "number" ? "🎯 Closest number" : ask === "ordering" ? "🔢 Put in order" : ask === "date" ? "📅 Pick a date" : ask === "multiple" ? "Multiple answers" : "One answer"),
          el("span", { class: "fuzzy-pv-question-points" }, q.timeLimit > 0 ? `${q.timeLimit}s · ${q.points} pts` : `${q.points} pts`),
        ),
        prompt,
      );
      if (ask === "number") {
        card.append(el("div", { class: "fuzzy-pv-answers" },
          el("div", { class: "fuzzy-pv-answer correct" },
            el("span", { class: "fuzzy-pv-answer-mark" }, "🎯"),
            el("span", { class: "fuzzy-pv-answer-text" }, `Target ${q.answer ?? "?"}${q.unit ? " " + q.unit : ""} · step ${q.step}${q.unit ? " " + q.unit : ""}`),
          ),
        ));
      } else if (ask === "ordering") {
        card.append(el("div", { class: "fuzzy-pv-answers" },
          ...(q.items || []).slice(0, 6).map((it: any, i: number) => el("div", { class: "fuzzy-pv-answer correct" },
            el("span", { class: "fuzzy-pv-answer-mark" }, `${i + 1}`),
            el("span", { class: "fuzzy-pv-answer-text" }, it.text),
          )),
        ));
      } else if (ask === "date") {
        card.append(el("div", { class: "fuzzy-pv-answers" },
          el("div", { class: "fuzzy-pv-answer correct" },
            el("span", { class: "fuzzy-pv-answer-mark" }, "📅"),
            el("span", { class: "fuzzy-pv-answer-text" }, `${q.parsedDate ? formatDateAnswer(q.parsedDate.year, q.parsedDate.month, q.parsedDate.day, q.precision) : "?"} · ${q.precision}`),
          ),
        ));
      } else {
        const answers = el("div", { class: "fuzzy-pv-answers" });
        q.options.slice(0, 6).forEach((o: any, i: number) => {
          const row = el("div", { class: `fuzzy-pv-answer${o.correct ? " correct" : ""}` },
            el("span", { class: "fuzzy-pv-answer-mark" }, o.correct ? "✓" : ("ABCDEFGH"[i] || String(i + 1))),
            el("span", { class: "fuzzy-pv-answer-text" }, o.text),
          );
          answers.append(row);
        });
        card.append(answers);
      }
      if ((q.media || []).length) {
        card.append(el("div", { class: "fuzzy-pv-question-media" }, ...q.media.map((m: any) => {
          const label = m.type === "video" ? (m.youtubeId ? "▶ YouTube" : "▶ Video") : m.type === "audio" ? "♪ Audio" : m.type === "chart" ? "▥ Chart" : "▣ Image";
          const range = m.type === "video" && (m.start != null || m.end != null)
            ? ` ${m.start != null ? `${m.start}s` : "0s"}–${m.end != null ? `${m.end}s` : "end"}`
            : "";
          return el("span", { class: "fuzzy-pv-media-chip" }, `${label}${range}`);
        })));
      }
      if (!q.valid) card.append(el("div", { class: "fuzzy-pv-question-invalid" }, q.error || "Invalid question"));
      wrap.append(card);
    }
    if (quiz.questions.length > 3) wrap.append(el("div", { class: "fuzzy-pv-placeholder" }, `+ ${quiz.questions.length - 3} more question${quiz.questions.length - 3 === 1 ? "" : "s"}`));
    return wrap;
  }

  function renderPreviewBlocks(blocks: any[]): any {
    const wrap = el("div", { class: "fuzzy-pv-blocks" });
    const out = [];
    for (const b of (blocks || []).slice(0, 20)) {
      const type = b.type;
      if (type === "divider") { out.push(el("hr", { class: "fuzzy-pv-hr" })); continue; }
      if (type === "step") continue;
      if (type === "link") {
        const info = parseLinkLine(b.text || "");
        if (info) {
          const meta = info.meta || {};
          out.push(el("div", { class: "fuzzy-pv-link" },
            el("div", { class: "fuzzy-pv-link-title" }, meta.title || info.url),
            el("div", { class: "fuzzy-pv-link-url" }, info.url),
          ));
        }
        continue;
      }
      if (type === "pagelink") {
        const mm = /^\[\[([^\]]+)\]\]$/.exec((b.text || "").trim());
        const target = mm ? (state.elements || []).find((e) => e.id === mm[1]) : null;
        const iconEl = target ? renderIconEl(target.icon, target.icon_image, { className: "pagelink-block-icon", color: target.icon_color }) : null;
        out.push(el("div", { class: "pagelink-block" }, iconEl || defaultTypeIcon("page", "pagelink-block-icon"), el("span", { class: "pagelink-block-title" }, target?.title || (mm ? mm[1] : "Missing page"))));
        continue;
      }
      if (type === "image") {
        const info = parseImageLine(b.text || "");
        if (info) out.push(el("img", { class: "fuzzy-pv-img", src: attachmentUrl(info.path), alt: info.alt || "" }));
        continue;
      }
      if (type === "drawing") {
        out.push(renderFuzzyDrawingBlock(b));
        continue;
      }
      const html = (text: any) => { const d = el("div"); d.innerHTML = renderInlineHtml(text || ""); return d; };
      if (type === "code") {
        out.push(el("pre", { class: "fuzzy-pv-code" }, b.text || ""));
        continue;
      }
      const tags: Record<string, string> = { h1: "h1", h2: "h2", h3: "h3", h4: "h4", quote: "blockquote" };
      const tag = tags[String(type)] || "p";
      const node = el(tag, { class: `fuzzy-pv-${tag}` });
      if (type === "bullet" || type === "numbered" || type === "todo") {
        const pre = type === "bullet" ? "• " : type === "todo" ? (b.checked ? "☑ " : "☐ ") : "";
        if (pre) node.append(pre);
      }
      node.append(html(b.text));
      out.push(node);
    }
    wrap.append(...out);
    return wrap;
  }
  
  function renderFuzzyPreviewLoading(hit: FuzzyHit): void {
    if (!fuzzy) return;
    fuzzy.previewEl.replaceChildren(el("div", { class: "fuzzy-pv-placeholder" }, "Loading preview…"));
  }
  
  function fuzzyPreviewKey(hit: FuzzyHit): string {
    return `${hit.kind}:${hit.id}`;
  }
  
  function cacheFuzzyPreview(key: string, value: { ok: boolean; data?: any }): void {
    if (!fuzzy) return;
    const cache = fuzzy.previewCache;
    if (!(cache instanceof Map)) return;
    cache.set(key, value);
    while (cache.size > 24) { const oldest = cache.keys().next().value; if (oldest === undefined) break; cache.delete(oldest); }
  }
  
  function renderFuzzyPreviewData(hit: FuzzyHit, d: any): void {
    if (!fuzzy) return;
    if (hit.kind === "page") {
      const iconEl = renderIconEl(d.properties?.icon ?? hit.icon, d.properties?.icon_image ?? hit.icon_image, { className: "fuzzy-pv-icon", color: d.properties?.icon_color ?? hit.icon_color });
      const blocks = d.blocks || [];
      const isRowPage = !!d.row;
      const parts = [
        el("div", { class: "fuzzy-pv-head" }, iconEl || defaultTypeIcon("page", "fuzzy-pv-icon"), el("span", { class: "fuzzy-pv-title" }, d.title || hit.title || "Untitled")),
      ];
      if (isRowPage) {
        // A row page's properties are the database columns: show label + value.
        const dbName = hit.parent_title || (state.elements || []).find((e) => e.id === d.row.table_id)?.title || "";
        if (dbName) parts.push(el("div", { class: "fuzzy-pv-meta" }, `Page in ${dbName}`));
        const props = (d.row_properties || []).filter((p: any) => !isTitleColumnDef({ key: p.name }));
        if (props.length) {
          const meta: Record<string, any> = {};
        for (const p of props) if (p.config && p.config.options) meta[p.name] = optionColorMap(p.config.options);
          parts.push(el("div", { class: "fuzzy-pv-props" }, ...props.map((p: any) => {
            const v = p.value;
            let valEl;
            if (Array.isArray(v)) {
              const pills = v.map((x: any) => (p.type === "multi_select" || p.type === "select" ? propertyPill(String(x), meta[p.name]?.[String(x)]) : el("span", { class: "chip" }, String(x))));
              valEl = el("span", { class: "fuzzy-pv-prop-v" }, pills.length ? pills : "—");
            } else if (typeof v === "boolean") {
              valEl = el("span", { class: "fuzzy-pv-prop-v" }, v ? "✓" : "—");
            } else if (v != null && v !== "") {
              valEl = el("span", { class: "fuzzy-pv-prop-v" }, String(v));
            } else {
              valEl = el("span", { class: "fuzzy-pv-prop-v muted" }, "—");
            }
            const typeDef = PROPERTY_TYPES.find((t) => t.id === p.type);
            const icon = (p.config && p.config.icon) || typeDef?.icon || "segment";
            return el("div", { class: "fuzzy-pv-prop" },
              el("span", { class: "fuzzy-pv-prop-k" }, el("span", { class: "prop-type-icon mi" }, icon), " ", p.label || p.name),
              valEl,
            );
          })));
        }
      }
      const pageType = String(d.properties?.page_type || "");
      if (pageType === "slides") {
        parts.push(renderFuzzySlidePreview(d));
      } else if (pageType === "quiz") {
        parts.push(renderFuzzyQuizPreview(d));
      } else if (blocks.length) {
        parts.push(renderPreviewBlocks(blocks));
      } else if (!isRowPage) {
        parts.push(el("div", { class: "fuzzy-pv-placeholder" }, "Empty page"));
      } else {
        parts.push(el("div", { class: "fuzzy-pv-placeholder" }, "No content"));
      }
      fuzzy.previewEl.replaceChildren(...parts);
    } else {
      const sidEl = (state.elements || []).find((e) => e.kind === "database" && e.id === hit.id);
      const iconEl = renderIconEl(d.icon ?? hit.icon, d.icon_image ?? hit.icon_image, { className: "fuzzy-pv-icon", color: sidEl?.icon_color ?? hit.icon_color });
      const cols = d.columns || [], rows = (d.rows || []).slice(0, 8);
      const tableHead = el("thead", {}, el("tr", {}, ...cols.map((c: any) => el("th", {}, String(c)))));
      const tableBody = el("tbody", {}, ...rows.map((row: any) =>
        el("tr", {}, ...cols.map((c: any) => {
          const v = row[c];
          return el("td", {}, v == null ? "" : Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v));
        })),
      ));
      const table = rows.length
        ? el("div", { class: "fuzzy-pv-tablewrap" },
            el("table", { class: "fuzzy-pv-table" }, tableHead, tableBody))
        : el("div", { class: "fuzzy-pv-placeholder" }, "No pages");
      fuzzy.previewEl.replaceChildren(
        el("div", { class: "fuzzy-pv-head" }, iconEl || defaultTypeIcon("database", "fuzzy-pv-icon"), el("span", { class: "fuzzy-pv-title" }, d.name || hit.title || "Untitled database")),
        el("div", { class: "fuzzy-pv-meta" }, `${(d.rows || []).length} page(s)${(d.rows || []).length > 8 ? " · showing first 8" : ""}`),
        table,
      );
    }
  }
  
  async function prefetchFuzzyPreview(hit: FuzzyHit): Promise<void> {
    if (!fuzzy || !hit) return;
    const key = fuzzyPreviewKey(hit);
    if (fuzzy.previewCache.has(key) || fuzzy.previewPrefetch.has(key)) return;
    fuzzy.previewPrefetch.add(key);
    try {
      const r = hit.kind === "page" ? await api.request("page", { id: hit.id }) : await api.request("table", { tableId: hit.id });
      if (fuzzy) cacheFuzzyPreview(key, r && r.ok ? { ok: true, data: r.result } : { ok: false });
    } catch { /* ignore prefetch errors */ }
    finally { if (fuzzy) fuzzy.previewPrefetch.delete(key); }
  }
  
  function prefetchAdjacentFuzzyPreviews(): void {
    if (!fuzzy) return;
    const n = fuzzy.results.length;
    if (!n) return;
    const curIdx = fuzzy.selected;
    const next = fuzzy.results[(curIdx + 1) % n];
    const prev = fuzzy.results[(curIdx - 1 + n) % n];
    if (next && next !== fuzzy.results[curIdx]) void prefetchFuzzyPreview(next);
    if (prev && prev !== next && prev !== fuzzy.results[curIdx]) void prefetchFuzzyPreview(prev);
  }
  
  async function loadFuzzyPreview(): Promise<void> {
    if (!fuzzy) return;
    const hit = fuzzy.results[fuzzy.selected];
    if (!hit) { fuzzy.previewEl.replaceChildren(el("div", { class: "fuzzy-pv-placeholder" }, "Nothing to preview")); return; }
    const seq = ++fuzzy.previewSeq;
    const key = fuzzyPreviewKey(hit);
    const cached = fuzzy.previewCache.get(key);
    if (cached) {
      if (cached.ok) renderFuzzyPreviewData(hit, cached.data);
      else fuzzy.previewEl.replaceChildren(el("div", { class: "fuzzy-pv-placeholder" }, "Couldn't load preview"));
      prefetchAdjacentFuzzyPreviews();
      return;
    }
    renderFuzzyPreviewLoading(hit);
    const req = hit.kind === "page" ? api.request("page", { id: hit.id }) : api.request("table", { tableId: hit.id });
    const r = await req;
    if (!fuzzy || seq !== fuzzy.previewSeq) return; // stale or closed
    const selectedHit = fuzzy.results[fuzzy.selected];
    if (!selectedHit || selectedHit.id !== hit.id) return;
    if (!r.ok) {
      cacheFuzzyPreview(key, { ok: false });
      fuzzy.previewEl.replaceChildren(el("div", { class: "fuzzy-pv-placeholder" }, "Couldn't load preview"));
      return;
    }
    cacheFuzzyPreview(key, { ok: true, data: r.result });
    renderFuzzyPreviewData(hit, r.result);
    prefetchAdjacentFuzzyPreviews();
  }
  function scheduleFuzzyPreview(): void {
    if (!fuzzy) return;
    clearTimeout(fuzzy.previewTimer);
    fuzzy.previewTimer = setTimeout(loadFuzzyPreview, 120);
  }
  
  function fuzzySearchOptions(): { recentIds: string[]; favoriteIds: string[] } {
    const seenRecent = new Set<string>();
    const recentIds: string[] = [];
    for (const r of state.recentElements || []) {
      if (!r || typeof r.id !== "string" || seenRecent.has(r.id)) continue;
      seenRecent.add(r.id);
      recentIds.push(r.id);
    }
    const favoriteIds = [...(state.elements || []), ...((state.library && state.library.elements) || [])]
      .filter((e) => e && (e.favorite || (e.properties && e.properties.favorite)))
      .map((e) => e.id);
    return { recentIds, favoriteIds };
  }
  
  function fuzzyEmptyHits(): FuzzyHit[] {
    const source = state.library && Array.isArray(state.library.elements) && state.library.elements.length
      ? state.library.elements
      : (state.elements || []);
    const seen = new Set();
    const hits: FuzzyHit[] = [];
    for (const e of source) {
      if (!e || !e.kind || !e.id) continue;
      const key = `${e.kind}:${e.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push(fuzzyElementHit(e));
    }
    const { recentIds, favoriteIds } = fuzzySearchOptions();
    const known = new Set(hits.map((h) => h.id));
    for (const r of state.recentElements || []) {
      if (!r || !r.id || known.has(r.id)) continue;
      if (r.kind !== "page" && r.kind !== "database") continue;
      hits.push(fuzzyElementHit(r));
      known.add(r.id);
    }
    return orderEmptyHits(hits, { recentIds, favoriteIds });
  }
  
  function fuzzyLocalTitleHits(): FuzzyHit[] {
    const seen = new Set();
    const hits: FuzzyHit[] = [];
    for (const e of [...(state.elements || []), ...((state.library && state.library.elements) || [])]) {
      if (!e || !e.kind || !e.id) continue;
      const key = `${e.kind}:${e.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push(fuzzyElementHit(e));
    }
    return hits;
  }
  
  async function runFuzzySearch(query: string, { localOnly = false }: { localOnly?: boolean } = {}): Promise<void> {
    if (!fuzzy) return;
    fuzzy.query = query;
    const seq = ++fuzzy.seq;
    const trimmed = query.trim();
    const options: { recentIds: string[]; favoriteIds: string[] } = fuzzySearchOptions();
    if (!trimmed) {
      const hits = fuzzyEmptyHits();
      fuzzy.results = hits;
      fuzzy.selected = hits.length ? 0 : -1;
      renderFuzzyList();
      scheduleFuzzyPreview();
      return;
    }
    // Instant local title results while the backend opens content search.
    const prevHit = fuzzy.results[fuzzy.selected];
    const localHits = fuzzyLocalTitleHits();
    fuzzy.results = rankResults(trimmed, localHits as any, options) as FuzzyHit[];
    if (prevHit) {
      const idx = fuzzy.results.findIndex((h: FuzzyHit) => h.kind === prevHit.kind && h.id === prevHit.id);
      fuzzy.selected = idx >= 0 ? idx : (fuzzy.results.length ? 0 : -1);
    } else {
      fuzzy.selected = fuzzy.results.length ? 0 : -1;
    }
    renderFuzzyList();
    scheduleFuzzyPreview();
    if (localOnly) return;
  
    const cacheKey = trimmed.toLowerCase();
    let hits = null;
    if (fuzzy.searchCache.has(cacheKey)) {
      hits = fuzzy.searchCache.get(cacheKey);
    } else {
      let r;
      try {
        r = await api.request("search", { query: trimmed, limit: 50 });
      } catch (err) {
        if (!fuzzy || seq !== fuzzy.seq) return;
        r = { ok: false, error: String((err as any)?.message || err) };
      }
      if (!fuzzy || seq !== fuzzy.seq) return;
      hits = r.ok ? (r.result?.results || []) : [];
      fuzzy.searchCache.set(cacheKey, hits);
      while (fuzzy.searchCache.size > 50) { const oldest = fuzzy.searchCache.keys().next().value; if (oldest === undefined) break; fuzzy.searchCache.delete(oldest); }
    }
    if (!fuzzy || seq !== fuzzy.seq || hits == null) return;
    const keepHit = fuzzy.results[fuzzy.selected] || prevHit;
    fuzzy.results = rankResults(trimmed, hits as any, { recentIds: options.recentIds, favoriteIds: options.favoriteIds }) as FuzzyHit[];
    if (keepHit) {
      const idx = fuzzy.results.findIndex((h: FuzzyHit) => h.kind === keepHit.kind && h.id === keepHit.id);
      fuzzy.selected = idx >= 0 ? idx : (fuzzy.results.length ? 0 : -1);
    } else {
      fuzzy.selected = fuzzy.results.length ? 0 : -1;
    }
    renderFuzzyList();
    scheduleFuzzyPreview();
  }
  
  function openFuzzyFinder(opts: FuzzyOptions = {}): void {
    const previousFocus = fuzzy?.previousFocus || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    closeFuzzyFinder({ restoreFocus: false });
    const overlay = el("div", { class: "fuzzy-overlay" });
    const input = el("input", {
      class: "fuzzy-input", type: "text", spellcheck: "false", autocomplete: "off",
      placeholder: "Search pages and databases…",
      value: opts.query || "",
      role: "combobox", "aria-expanded": "true", "aria-controls": "fuzzy-list", "aria-autocomplete": "list",
      "aria-activedescendant": "", "aria-label": "Search pages and databases",
    });
    const listEl = el("div", { class: "fuzzy-list", id: "fuzzy-list", role: "listbox", "aria-label": "Search results" });
    const previewEl = el("div", { class: "fuzzy-preview", "aria-label": "Preview" },
      el("div", { class: "fuzzy-pv-placeholder" }, "Nothing to preview"));
    const statusEl = el("span", { class: "fuzzy-status", role: "status", "aria-live": "polite" });
    const panel = el("div", { class: "fuzzy-panel", role: "dialog", "aria-modal": "true", "aria-label": "Search pages and databases" },
      el("div", { class: "fuzzy-input-row" }, input, el("span", { class: "fuzzy-esc-hint" }, "Esc")),
      el("div", { class: "fuzzy-body" }, listEl, previewEl),
      el("div", { class: "fuzzy-foot" },
        el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "↑↓"), " move"),
        el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "Enter"), opts.openInNewTab ? " open in new tab" : " open"),
        el("span", {}, el("kbd", { class: "fuzzy-kbd" }, formatShortcut("Enter", platform)), " open in new tab"),
        el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "Shift+Enter"), " new window"),
        statusEl,
      ),
    );
    overlay.append(panel);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) closeFuzzyFinder(); });
    const appRoot = document.getElementById("app");
    const appRootHadInert = !!(appRoot && appRoot.hasAttribute("inert"));
    if (appRoot && !appRootHadInert) appRoot.setAttribute("inert", "");
    document.body.append(overlay);
    fuzzy = {
      overlay, panel, input, listEl, previewEl, statusEl, results: [], selected: -1, seq: 0, previewSeq: 0,
      query: opts.query || "", searchTimer: null, previewTimer: null, openInNewTab: !!opts.openInNewTab,
      previewCache: new Map(), previewPrefetch: new Set(), searchCache: new Map(),
      previousFocus, appRoot, appRootHadInert,
    };
  
    input.addEventListener("input", () => {
      if (!fuzzy) return;
      clearTimeout(fuzzy.searchTimer);
      const q = input.value;
      void runFuzzySearch(q, { localOnly: true });
      fuzzy.searchTimer = setTimeout(() => runFuzzySearch(q), 100);
    });
    input.addEventListener("keydown", (e: any) => {
      if (!fuzzy) return;
      if (e.key === "Tab") {
        const focusables = [...panel.querySelectorAll('button:not([disabled]):not([tabindex="-1"]), input:not([disabled])')]
          .filter((node: any) => !node.hasAttribute("disabled") && node.getClientRects().length);
        if (!focusables.length) { e.preventDefault(); e.stopPropagation(); return; }
        const idx = focusables.indexOf(document.activeElement);
        const next = e.shiftKey
          ? (idx <= 0 ? focusables.length - 1 : idx - 1)
          : (idx < 0 || idx === focusables.length - 1 ? 0 : idx + 1);
        e.preventDefault(); e.stopPropagation();
        focusables[next].focus();
        return;
      }
      if (e.key === "ArrowDown") { e.preventDefault(); fuzzySelect(fuzzy.selected + 1); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); fuzzySelect(fuzzy.selected - 1); return; }
      if (e.key === "Home" && fuzzy.results.length) { e.preventDefault(); fuzzySelect(0); return; }
      if (e.key === "End" && fuzzy.results.length) { e.preventDefault(); fuzzySelect(fuzzy.results.length - 1); return; }
      if (e.key === "Enter") {
        e.preventDefault();
        const hit = fuzzy.results[fuzzy.selected];
        if (hit) fuzzyOpen(hit, fuzzy.openInNewTab || e.ctrlKey || e.metaKey, e.shiftKey);
        else if (fuzzy.query.trim()) void fuzzyCreatePageFromQuery();
        return;
      }
      if (e.key === "Escape") { e.preventDefault(); closeFuzzyFinder(); return; }
      e.stopPropagation();
    });
    runFuzzySearch(opts.query || "");
    requestAnimationFrame(() => input.focus());
  }
  return { openFuzzyFinder, closeFuzzyFinder, isFuzzyOpen: () => !!fuzzy };
}
