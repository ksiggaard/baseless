// Built-in AI assistant: chat panel, mode controls, tools/confirmations,
// article pulling, selection context and AI settings/assist boxes.
import { displayWorkspaceName, isElementPrivate, formatShortcut } from "../workspace-ui.js";
import { rowValue } from "../row-value.js";
import { rowPropertyEntries, propTypeForColumn, optionNames } from "../properties-model.js";
import { serializeDrawingBlock } from "../drawing-model.js";
import { formatImageLine } from "../image-block.js";
import { toolRequiresConfirmation, describeToolCall } from "../../ai-tools.js";
import { AI_MODES, normalizeAiMode, nextAiMode, aiModeInfo, aiModeAllowsTool } from "../../ai-modes.js";
import { AI_SHEET_DEFAULT_FRACTION, resolveAiPanelPlacement, clampAiSheetHeight, aiSheetHeightToFraction, AI_PANEL_DEFAULT_WIDTH, clampAiPanelWidth } from "../ai-sheet.js";
import { buildAiContext, aiContextLabel, clipText as clipAiText } from "../ai-context.js";
import { renderAiMarkdown } from "../ai-markdown.js";
import { extractRemoteImageLines, replaceRemoteImageLines } from "../ai-page-images.js";
import { convertMarkdownTables } from "../ai-page-tables.js";
import { normalizeArticleUrl, articleNeedsClarification, articleTitle, articleMarkdown } from "../../article-clip.js";
import { normalizeDatabasePlan, normalizeAddColumnArgs } from "../../ai-database.js";
import { buildAiDrawing } from "../../ai-drawing.js";
import { AI_FEATURE_GUIDE_TOPICS, featureGuideFor } from "../../ai-feature-guide.js";
import { checkQuizPage } from "../quiz-model.js";
import { normalizeAttachments, attachmentFromDataUrl, attachmentFromBase64, attachmentDataUrl, imagePathsFromBlocks, mimeFromName, MAX_AI_ATTACHMENTS } from "../../ai-attachments.js";
import type { ElBuilder } from "./types.js";

export interface AiPanelContext {
  AI_PROVIDER_FALLBACK: any;
  aiConfigured: any;
  aiInlineAssistEnabled: any;
  api: any;
  attachmentUrl: (rel: string) => string;
  buttonMappingSources: any;
  buttonTableName: any;
  canAddImages: any;
  compressImageForStorage: any;
  confirmDialog: any;
  el: ElBuilder;
  getButtonColumnDefs: any;
  openElement: any;
  openLibrary: any;
  openSettings: any;
  openWorkspaceView: any;
  platform: string;
  realTableId: any;
  refreshAiWorkspace: any;
  refreshWorkspaceMeta: any;
  reload: any;
  render: any;
  savePageRequest: any;
  showToast: any;
  state: any;
  workspaceReadonly: any;
}

export function createAiPanelFeature(ctx: AiPanelContext) {
  const { AI_PROVIDER_FALLBACK, aiConfigured, aiInlineAssistEnabled, api, attachmentUrl, buttonMappingSources, buttonTableName, canAddImages, compressImageForStorage, confirmDialog, el, getButtonColumnDefs, openElement, openLibrary, openSettings, openWorkspaceView, platform, realTableId, refreshAiWorkspace, refreshWorkspaceMeta, reload, render, savePageRequest, showToast, state, workspaceReadonly } = ctx;
  async function buildButtonAiContext(ctxSnapshot: any = {}) {
    const [tablesRes, libRes] = await Promise.all([
      api.request("tables", { exclude_private: true }).catch(() => null),
      api.request("library", { exclude_private: true }).catch(() => null),
    ]);
    const typeOf = (c: any) => propTypeForColumn(c || {});
    const tables = (tablesRes && tablesRes.ok && tablesRes.result ? tablesRes.result.tables || [] : [])
      .filter((t: any) => t && !t.private && !isElementPrivate(t))
      .slice(0, 80)
      .map((t: any) => ({
        id: t.id,
        name: t.name || t.id,
        columns: (Array.isArray(t.columns) ? t.columns : [])
          .filter((c: any) => c && !c.private)
          .slice(0, 120)
          .map((c: any) => ({ key: c.key, label: c.label || c.key, type: typeOf(c) })),
      }));
    const libEls = libRes && libRes.ok && libRes.result && Array.isArray(libRes.result.elements) ? libRes.result.elements : [];
    const seen = new Set();
    const pages: any[] = [];
    const pushEl = (e: any) => {
      if (!e || e.kind !== "page" || !e.id || seen.has(e.id) || isElementPrivate(e)) return;
      seen.add(e.id);
      pages.push({ id: e.id, title: e.title || e.id });
    };
    for (const e of libEls) pushEl(e);
    for (const e of state.elements || []) pushEl(e);
    const currentTableId = String((ctxSnapshot && ctxSnapshot.tableId) || "").trim();
    const currentPageId = String((ctxSnapshot && ctxSnapshot.pageId) || "").trim();
    const curTable = tables.find((t: any) => t.id === currentTableId) || null;
    let currentColumns = curTable ? curTable.columns : [];
    if (!currentColumns.length && currentTableId) {
      const defs = getButtonColumnDefs(currentTableId);
      currentColumns = defs.map((d: any) => ({ key: d.key, label: d.label || d.key, type: typeOf(d) }));
    }
    return {
      currentTableId,
      currentTableName: curTable ? curTable.name : (currentTableId ? buttonTableName(currentTableId) : ""),
      currentPageId,
      currentPageTitle: (ctxSnapshot && ctxSnapshot.title) || "",
      currentColumns,
      currentProperties: buttonMappingSources(ctxSnapshot || {}).map((s: any) => ({ key: s.id, label: s.label })),
      databases: tables,
      pages: pages.slice(0, 250),
    };
  }

  function buildFormulaAiContext({ tableId, def = null, defs = [], sel = null, openTableData = null, sampleTable = "", sampleRow = "" }: any = {}) {
    const columns = (Array.isArray(defs) ? defs : []).filter(Boolean).map((d: any) => {
      const pt = propTypeForColumn(d);
      const out: any = { key: d.key, label: d.label || d.key, type: pt };
      if (d.config && Array.isArray(d.config.options)) out.options = optionNames(d.config.options);
      if (pt === "relation" && d.config && d.config.relation && d.config.relation.target_table) out.targetTableId = d.config.relation.target_table;
      return out;
    });
    const currentColumn = def ? { key: def.key || null, label: def.label || def.key || "Formula", type: propTypeForColumn(def) } : null;
    const sampleValues: any = {};
    const data = sel && sel.kind === "page" && sel.data ? sel.data : null;
    if (data && data.row && Array.isArray(data.row_properties)) {
      for (const e of rowPropertyEntries(data.row_properties)) {
        if (!e || !e.name || e.type === "button") continue;
        sampleValues[e.label || e.name] = e.value;
      }
    } else if (openTableData && Array.isArray(openTableData.rows) && openTableData.rows.length) {
      const row = openTableData.rows[0] || {};
      for (const d of defs || []) {
        const label = d.label || d.key;
        if (row && Object.prototype.hasOwnProperty.call(row, label)) sampleValues[label] = rowValue(row, d);
      }
    }
    const tid = sampleTable || realTableId(tableId) || "";
    return {
      tableId: tid,
      tableName: tid ? buttonTableName(tid) : "",
      currentColumn,
      columns,
      sampleValues,
      sampleRowId: sampleRow || null,
    };
  }

  function createAiAssistBox({ kind, hint, placeholder, buttonLabel, context, getCurrent, onApply }: any) {
    if (!aiInlineAssistEnabled()) return null;
    const configured = aiConfigured();
    const input = el("textarea", {
      class: "ai-assist-input", rows: "2", placeholder,
      "aria-label": kind === "button" ? "Describe the button flow" : "Describe the formula",
    });
    const runBtn = el("button", {
      class: "small-btn ai-assist-run", type: "button",
      disabled: !configured ? "" : null,
      title: configured ? "Generate with AI" : "Configure AI in Settings → AI",
    }, el("span", { class: "mi", "aria-hidden": "true" }, "auto_awesome"), buttonLabel);
    const status = el("div", { class: "ai-assist-status", role: "status" });
    if (!configured) status.textContent = "Configure AI in Settings → AI to use this.";
    const run = async () => {
      if (!aiConfigured()) { status.textContent = "Configure AI in Settings → AI first."; status.classList.add("is-error"); return; }
      const description = input.value.trim();
      if (!description) {
        status.textContent = "Describe what you want first.";
        status.classList.add("is-error");
        input.focus();
        return;
      }
      if (runBtn.classList.contains("is-loading")) return;
      runBtn.classList.add("is-loading");
      runBtn.disabled = true;
      input.disabled = true;
      status.classList.remove("is-error");
      status.textContent = "Asking the assistant…";
      try {
        const ctx = typeof context === "function" ? await context() : context;
        const current = typeof getCurrent === "function" ? getCurrent() : getCurrent;
        const r = await api.aiGenerate?.({ kind, description, current, context: ctx });
        if (!r || !r.ok) throw new Error((r && r.error) || "AI request failed");
        await onApply(r.content || "", { description, context: ctx });
        status.textContent = "AI updated this editor — review the changes, then Save.";
      } catch (e: any) {
        status.textContent = (e && e.message) || "AI request failed";
        status.classList.add("is-error");
      } finally {
        runBtn.classList.remove("is-loading");
        runBtn.disabled = !aiConfigured();
        input.disabled = false;
      }
    };
    runBtn.addEventListener("click", (e: any) => { e.preventDefault(); e.stopPropagation(); void run(); });
    input.addEventListener("keydown", (e: any) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); e.stopPropagation(); void run(); }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); }
    });
    return el("div", { class: "ai-assist-box", "data-ai-assist": kind },
      el("div", { class: "ai-assist-head" },
        el("span", { class: "mi ai-assist-icon", "aria-hidden": "true" }, "auto_awesome"),
        el("span", { class: "ai-assist-title" }, "AI assist"),
        el("span", { class: "ai-assist-hint" }, hint),
      ),
      el("div", { class: "ai-assist-row" }, input, runBtn),
      status,
    );
  }

  let aiCapturedText = "";

  function selectionTextFromElement(el: any) {
    if (!el || !el.matches?.("input, textarea")) return "";
    try {
      const start = el.selectionStart, end = el.selectionEnd;
      if (typeof start === "number" && typeof end === "number" && end > start) {
        return String(el.value || "").slice(start, end);
      }
    } catch { /* some input types do not expose selection offsets */ }
    return "";
  }

  function selectedTextOutsideAi() {
    const active = document.activeElement;
    if (active instanceof Element && !active.closest?.(".ai-panel")) {
      const text = selectionTextFromElement(active);
      if (text) return text;
    }
    const s = window.getSelection?.();
    if (s && s.rangeCount && !s.isCollapsed) {
      const n = s.anchorNode;
      const elem: any = n && (n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement);
      if (!elem?.closest?.(".ai-panel")) return s.toString();
    }
    return "";
  }

  function trackAiTextSelection() {
    if (!state.ai.prefs.enabled) return;
    if (isElementPrivate(state.selection && state.selection.data)) return;
    const s = window.getSelection?.();
    if (!s || !s.rangeCount || s.isCollapsed) return;
    const n = s.anchorNode;
    const elem: any = n && (n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement);
    if (elem?.closest?.(".ai-panel")) return;
    const text = s.toString().trim();
    if (text) aiCapturedText = text;
  }
  document.addEventListener("selectionchange", trackAiTextSelection);
  document.addEventListener("select", (e: any) => {
    if (!state.ai.prefs.enabled) return;
    if (isElementPrivate(state.selection && state.selection.data)) return;
    const t = e.target;
    if (!(t instanceof Element) || !t.matches?.("input, textarea") || t.closest?.(".ai-panel")) return;
    const text = selectionTextFromElement(t).trim();
    if (text) aiCapturedText = text;
  }, true);
  document.addEventListener("mousedown", (e: any) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest?.(".ai-panel, .ai-toggle-btn, .super-panel")) return;
    aiCapturedText = "";
  }, true);

  function captureAiSelection() {
    const sel = state.selection;
    const out: any = { text: "", blocks: [], rows: [] };
    const live = selectedTextOutsideAi().trim();
    out.text = live || aiCapturedText || "";
    if (sel && sel.kind === "page" && sel.data && state.selectedBlocks.size) {
      const blocks = Array.isArray(sel.data.blocks) ? sel.data.blocks : [];
      blocks.forEach((b: any, index: any) => {
        if (!state.selectedBlocks.has(String(b.__uid))) return;
        out.blocks.push({
          index, type: b.type || "paragraph", text: b.text || "",
          ...(b.checked ? { checked: true } : {}), ...(b.depth ? { depth: b.depth } : {}),
        });
      });
    }
    if (sel && sel.kind === "database" && sel.data) {
      const ids = state.rowSelection[sel.id];
      if (ids && ids.size) {
        const rows = Array.isArray(sel.data.rows) ? sel.data.rows : [];
        for (const row of rows) if (row && ids.has(row.id)) out.rows.push(row);
      }
    }
    return out;
  }

  function aiContextSnapshot() {
    if (isElementPrivate(state.selection && state.selection.data)) aiCapturedText = "";
    return buildAiContext({
      workspaceName: displayWorkspaceName(state.meta, state.root),
      platform: platform,
      meta: state.meta,
      elements: state.elements,
      tabs: state.tabs,
      activeTab: state.activeTab,
      selection: state.selection,
      gitStatus: state.gitStatus,
      settingsTab: state.settingsTab,
      library: state.library,
      revision: state.revision,
      userSelection: captureAiSelection(),
    });
  }

  function activeAiChat() {
    const id = state.ai.activeChatId;
    return id ? (state.ai.chats.find((c: any) => c.id === id) || null) : null;
  }

  function newAiChatId() {
    return `chat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function ensureActiveAiChat() {
    let chat = activeAiChat();
    if (!chat) {
      const now = new Date().toISOString();
      chat = { id: newAiChatId(), title: "New chat", createdAt: now, updatedAt: now, messages: [] };
      state.ai.chats.unshift(chat);
      state.ai.activeChatId = chat.id;
    }
    return chat;
  }

  function persistAiChats() {
    try {
      const res = api.aiChatsSave?.(state.ai.chats);
      if (res && typeof res.catch === "function") res.catch(() => {});
    } catch { /* storage failure is non-fatal for the UI */ }
  }

  async function deleteAiChat(id: any) {
    const chat = state.ai.chats.find((c: any) => c.id === id);
    if (!chat) return;
    state.ai.chatsMenuOpen = false;
    render();
    const ok = await confirmDialog({
      title: "Delete this chat?",
      message: "Chats are saved on this computer and never synced to Git; messages are sent to your selected AI provider while you chat. This deletes the conversation.",
      confirmLabel: "Delete chat",
    });
    if (!ok) return;
    state.ai.chats = state.ai.chats.filter((c: any) => c.id !== id);
    if (state.ai.activeChatId === id) {
      state.ai.activeChatId = null;
      state.ai.error = "";
    }
    persistAiChats();
    render();
  }

  async function clearAllAiChats() {
    if (!state.ai.chats.length) return;
    state.ai.chatsMenuOpen = false;
    render();
    const ok = await confirmDialog({
      title: "Delete all chats?",
      message: "Chats are saved on this computer and never synced to Git; messages are sent to your selected AI provider while you chat. This deletes every conversation.",
      confirmLabel: "Delete all chats",
    });
    if (!ok) return;
    state.ai.chats = [];
    state.ai.activeChatId = null;
    state.ai.error = "";
    persistAiChats();
    render();
  }

  function focusAiComposer() {
    requestAnimationFrame(() => (document.querySelector(".ai-input") as any)?.focus({ preventScroll: true }));
  }

  function openAiChat() {
    if (!state.ai.prefs.enabled) {
      openSettings({ tab: "ai" });
      return;
    }
    state.ai.open = true;
    render();
    focusAiComposer();
  }

  function toggleAiChat() {
    if (state.ai.prefs.enabled && state.ai.open) {
      toggleAiPanel(false);
      return;
    }
    openAiChat();
  }

  function startNewAiChat() {
    if (!state.ai.prefs.enabled) {
      openSettings({ tab: "ai" });
      return;
    }
    state.ai.activeChatId = null;
    state.ai.error = "";
    state.ai.chatsMenuOpen = false;
    state.ai.open = true;
    render();
    focusAiComposer();
  }

  function toggleAiPanel(next: any = !state.ai.open) {
    if (next && !state.ai.prefs.enabled) {
      openSettings({ tab: "ai" });
      return;
    }
    if (!next && state.ai.pendingConfirm) {
      const pending = state.ai.pendingConfirm;
      state.ai.pendingConfirm = null;
      pending.resolve(false);
    }
    state.ai.open = !!next;
    if (!next) { state.ai.modeMenuOpen = false; state.ai.chatsMenuOpen = false; }
    render();
  }

  function renderAiToggleButton() {
    if (!state.ai.prefs.enabled) return null;
    return el("button", {
      class: `ai-toggle-btn${state.ai.open ? " active" : ""}`,
      type: "button",
      title: `${state.ai.open ? "Close assistant" : "Open assistant"} (${formatShortcut("Shift+A", platform)})`,
      "aria-label": "Assistant",
      "aria-pressed": state.ai.open ? "true" : "false",
      onclick: () => toggleAiPanel(),
    }, el("span", { class: "mi" }, "auto_awesome"));
  }

  function setAiMode(mode: any) {
    state.ai.mode = normalizeAiMode(mode);
    state.ai.modeMenuOpen = false;
    try { localStorage.setItem("baseless.aiMode", state.ai.mode); } catch { /* ignore */ }
    render();
  }

  function cycleAiMode() {
    setAiMode(nextAiMode(state.ai.mode, 1));
  }

  function aiModeCycleFromKeyboard() {
    if (!state.ai.prefs.enabled || !state.ai.open) return false;
    const ae = document.activeElement;
    if (ae && typeof ae.closest === "function" && ae.closest(".ai-panel")) return true;
    if (ae && (ae.matches?.("input, textarea, select, [contenteditable=\"true\"]") || (ae as any).isContentEditable)) return false;
    return true;
  }

  /**
   * Position a fixed-position popover menu above its trigger, clamped to the
   * viewport so it is never clipped by the panel's overflow or the window edge.
   * Returns a function to re-apply it after layout (e.g. on window resize).
   */
  function positionAiPopoverMenu(anchor: any, menu: any, align: string = "left") {
    if (!anchor || !menu) return () => {};
    const apply = () => {
      if (!menu.isConnected) return;
      const r = anchor.getBoundingClientRect();
      const w = menu.offsetWidth || 270;
      const h = menu.offsetHeight || 200;
      const margin = 8;
      const gap = 6;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let left = align === "right" ? r.right - w : r.left;
      left = Math.max(margin, Math.min(left, vw - w - margin));
      let bottom = vh - r.top + gap;
      if (r.top - gap - h < margin) bottom = Math.max(margin, vh - r.bottom + 44);
      menu.style.left = `${Math.round(left)}px`;
      menu.style.bottom = `${Math.round(bottom)}px`;
    };
    requestAnimationFrame(apply);
    return apply;
  }

  function renderAiModeControl(modeInfo: any) {
    const menuOpen = state.ai.modeMenuOpen === true;
    const trigger = el("button", {
      class: "ai-mode-trigger",
      type: "button",
      title: `${modeInfo.label} mode — ${modeInfo.hint} (Shift+Tab cycles modes)`,
      "aria-haspopup": "menu",
      "aria-expanded": menuOpen ? "true" : "false",
      "aria-label": `Assistant mode: ${modeInfo.label}`,
      onclick: (e: any) => {
        e.stopPropagation();
        state.ai.chatsMenuOpen = false;
        state.ai.modeMenuOpen = !menuOpen;
        render();
      },
    },
      el("span", { class: "mi", "aria-hidden": "true" }, modeInfo.icon),
      el("span", { class: "ai-mode-name" }, modeInfo.label),
      el("span", { class: "mi ai-mode-caret", "aria-hidden": "true" }, "expand_more"),
    );
    const menu = menuOpen
      ? el("div", { class: "ai-mode-menu ai-fixed-menu", role: "menu", "aria-label": "Assistant mode" },
          ...AI_MODES.map((m: any) => el("button", {
            class: `ai-mode-option${modeInfo.id === m.id ? " active" : ""}`,
            type: "button",
            role: "menuitemradio",
            "aria-checked": modeInfo.id === m.id ? "true" : "false",
            onclick: (e: any) => { e.stopPropagation(); setAiMode(m.id); },
          },
            el("span", { class: "mi", "aria-hidden": "true" }, m.icon),
            el("span", { class: "ai-mode-option-text" },
              el("span", { class: "ai-mode-option-label" }, m.label),
              el("span", { class: "ai-mode-option-hint" }, m.hint),
            ),
            modeInfo.id === m.id ? el("span", { class: "mi ai-mode-check", "aria-hidden": "true" }, "check") : null,
          )),
        )
      : null;
    const wrap = el("div", { class: "ai-mode-select" }, trigger, menu);
    if (menu) {
      const apply = positionAiPopoverMenu(trigger, menu, "left");
      menu.addEventListener("click", (e: any) => e.stopPropagation());
      window.addEventListener("resize", apply, { once: true });
    }
    return wrap;
  }

  function renderAiChatHistoryControl() {
    const menuOpen = state.ai.chatsMenuOpen === true;
    const chats = state.ai.chats.slice().sort((a: any, b: any) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    const trigger = el("button", {
      class: "ai-chats-trigger",
      type: "button",
      title: "Previous chats — saved on this computer, never synced to Git",
      "aria-haspopup": "menu",
      "aria-expanded": menuOpen ? "true" : "false",
      "aria-label": "Previous chats",
      onclick: (e: any) => {
        e.stopPropagation();
        state.ai.modeMenuOpen = false;
        state.ai.chatsMenuOpen = !menuOpen;
        render();
      },
    },
      el("span", { class: "mi", "aria-hidden": "true" }, "history"),
      el("span", { class: "ai-chats-name" }, "Chats"),
      el("span", { class: "mi ai-chats-caret", "aria-hidden": "true" }, "expand_more"),
    );
    const rows = chats.map((c: any) => {
      const title = String(c.title || "").trim() || "New chat";
      const active = state.ai.activeChatId === c.id;
      return el("div", { class: `ai-chats-row${active ? " active" : ""}` },
        el("button", {
          class: `ai-chats-option${active ? " active" : ""}`,
          type: "button",
          role: "menuitemradio",
          "aria-checked": active ? "true" : "false",
          title,
          onclick: (e: any) => {
            e.stopPropagation();
            state.ai.activeChatId = c.id;
            state.ai.error = "";
            state.ai.chatsMenuOpen = false;
            render();
          },
        },
          el("span", { class: "ai-chats-option-title" }, title),
          active ? el("span", { class: "mi ai-chats-check", "aria-hidden": "true" }, "check") : null,
        ),
        el("button", {
          class: "ai-chat-delete ai-icon-btn",
          type: "button",
          title: `Delete chat: ${title}`,
          "aria-label": `Delete chat: ${title}`,
          onclick: (e: any) => { e.stopPropagation(); void deleteAiChat(c.id); },
        }, el("span", { class: "mi", "aria-hidden": "true" }, "delete")),
      );
    });
    const menu = menuOpen
      ? el("div", { class: "ai-chats-menu ai-fixed-menu", role: "menu", "aria-label": "Previous chats" },
          rows.length
            ? el("div", { class: "ai-chats-list" }, ...rows)
            : el("div", { class: "ai-chats-empty" }, "No previous chats"),
          chats.length
            ? el("div", { class: "ai-chats-foot" },
                el("button", { class: "ai-chats-clear", type: "button", onclick: (e: any) => { e.stopPropagation(); void clearAllAiChats(); } }, "Delete all chats"),
              )
            : null,
        )
      : null;
    const wrap = el("div", { class: "ai-chats-select" }, trigger, menu);
    if (menu) {
      const apply = positionAiPopoverMenu(trigger, menu, "left");
      menu.addEventListener("click", (e: any) => e.stopPropagation());
      window.addEventListener("resize", apply, { once: true });
    }
    return wrap;
  }

  function renderAiMessage(msg: any) {
    if (!msg || typeof msg !== "object") return null;
    if (msg.role === "user") {
      const atts = Array.isArray(msg.attachments) ? msg.attachments : [];
      return el("div", { class: "ai-msg user" },
        el("div", { class: "ai-msg-label" }, "You"),
        atts.length ? el("div", { class: "ai-msg-attachments" },
          ...atts.map((a: any) => el("img", { class: "ai-msg-attachment", src: attachmentDataUrl(a), alt: a.name || "Attached image", title: a.name || "" })),
        ) : null,
        String(msg.content || "").trim() ? el("div", { class: "ai-msg-body" }, String(msg.content || "")) : null,
      );
    }
    if (msg.role === "assistant") {
      const content = String(msg.content || "").trim();
      if (!content) return null;
      const body = el("div", { class: "ai-msg-body ai-md" });
      body.innerHTML = renderAiMarkdown(content);
      body.addEventListener("click", (e: any) => {
        const a = e.target.closest?.("a");
        if (!a) return;
        const m = /^baseless:\/\/(page|database)\/([A-Za-z0-9_-]+)$/i.exec(a.getAttribute("href") || "");
        if (!m) return;
        e.preventDefault();
        openElement(String(m[1]).toLowerCase(), m[2]);
      });
      return el("div", { class: "ai-msg assistant" },
        el("div", { class: "ai-msg-label" }, el("span", { class: "mi" }, "auto_awesome"), "Assistant"),
        body,
      );
    }
    if (msg.role === "tool") {
      const denied = msg.denied === true;
      const failed = msg.ok === false && !denied;
      const icon = denied ? "block" : failed ? "error" : "check_circle";
      const status = denied ? "Denied" : failed ? "Failed" : "Done";
      return el("div", {
        class: `ai-tool-row ${failed ? "error" : denied ? "denied" : "ok"}`,
        title: clipAiText(String(msg.content || ""), 800),
      },
        el("span", { class: "mi" }, icon),
        el("span", { class: "ai-tool-name" }, describeToolCall(msg.name, msg.arguments || {})),
        el("span", { class: "ai-tool-status" }, status),
      );
    }
    return null;
  }

  function renderAiConfirmCard() {
    const pending = state.ai.pendingConfirm;
    if (!pending) return null;
    const tc = pending.toolCall || {};
    if (tc.name === "web_image") {
      const a = tc.arguments || {};
      const rawUrl = String(a.url || "");
      const safePreview = /^https?:\/\//i.test(rawUrl) ? rawUrl : "";
      return el("div", { class: "ai-confirm-card ai-confirm-image", role: "alertdialog", "aria-label": "Allow image download" },
        el("div", { class: "ai-confirm-title" }, "Allow downloading this image from the internet?"),
        safePreview ? el("img", { class: "ai-confirm-image-preview", src: safePreview, alt: a.alt || "Image preview", loading: "lazy" }) : null,
        el("div", { class: "ai-confirm-desc" }, describeToolCall(tc.name, a)),
        el("div", { class: "ai-confirm-note" }, "The image is downloaded into this workspace as an asset so it can be shown in a page, cover, slide or quiz question. Only allow images you trust."),
        el("div", { class: "ai-confirm-actions" },
          el("button", { class: "small-btn", type: "button", onclick: () => resolveAiConfirmation(false) }, "Deny"),
          el("button", { class: "small-btn", type: "button", title: `Allow all images from ${aiImageHostOf(rawUrl) || "this site"} for this chat`, onclick: () => resolveAiConfirmation("host") }, "Allow this site"),
          el("button", { class: "small-btn confirm-danger", type: "button", onclick: () => resolveAiConfirmation(true) }, "Allow once"),
        ),
      );
    }
    return el("div", { class: "ai-confirm-card", role: "alertdialog", "aria-label": "Confirm destructive AI action" },
      el("div", { class: "ai-confirm-title" }, "Confirm action"),
      el("div", { class: "ai-confirm-desc" }, describeToolCall(tc.name, tc.arguments || {})),
      el("pre", { class: "ai-confirm-args" }, clipAiText(JSON.stringify(tc.arguments || {}, null, 2), 1000)),
      el("div", { class: "ai-confirm-note" }, "This action can remove or overwrite workspace data. The assistant will only run it if you allow it."),
      el("div", { class: "ai-confirm-actions" },
        el("button", { class: "small-btn", type: "button", onclick: () => resolveAiConfirmation(false) }, "Deny"),
        el("button", { class: "small-btn confirm-danger", type: "button", onclick: () => resolveAiConfirmation(true) }, "Allow once"),
      ),
    );
  }

  /** Hostname of an image URL (for the "allow this site for this chat" shortcut). */
  function aiImageHostOf(url: any): string {
    try { return new URL(String(url || "")).hostname.toLowerCase(); } catch { return ""; }
  }

  /** True when the user already allowed images from this URL's site in this chat. */
  function aiImageHostAllowed(chat: any, url: any): boolean {
    const host = aiImageHostOf(url);
    if (!host || !chat) return false;
    const list = Array.isArray(chat.imageAllowedHosts) ? chat.imageAllowedHosts : [];
    return list.includes(host);
  }

  /** A web_image call is pre-approved when its site was allowed for this chat. */
  function aiImageHostAllowedForCall(chat: any, tc: any): boolean {
    return !!(tc && tc.name === "web_image" && aiImageHostAllowed(chat, tc.arguments && tc.arguments.url));
  }

  function rememberAiImageHost(chat: any, url: any): void {
    const host = aiImageHostOf(url);
    if (!host || !chat) return;
    const list = Array.isArray(chat.imageAllowedHosts) ? chat.imageAllowedHosts : [];
    if (!list.includes(host)) {
      list.push(host);
      chat.imageAllowedHosts = list.slice(-40);
    }
  }

  /** Ask the user to allow downloading one internet image (web_image tool or
   *  an inline remote image in update_page). Resolves true when allowed;
   *  "host" results are remembered for the chat. */
  async function confirmAiImageDownload(chat: any, url: any, alt: any = ""): Promise<boolean> {
    if (aiImageHostAllowed(chat, url)) return true;
    const res: any = await requestAiConfirmation({ name: "web_image", arguments: { url: String(url || ""), ...(alt ? { alt: String(alt) } : {}) } });
    if (res === "host") { rememberAiImageHost(chat, url); return true; }
    return res === true;
  }

  function resolveAiConfirmation(allow: any) {
    const pending = state.ai.pendingConfirm;
    if (!pending) return;
    state.ai.pendingConfirm = null;
    pending.resolve(allow === "host" ? "host" : !!allow);
    render();
  }

  function requestAiConfirmation(toolCall: any): Promise<any> {
    return new Promise((resolve: any) => {
      state.ai.pendingConfirm = { toolCall, resolve };
      render();
    });
  }

  const AI_PANEL_TRANSITION_MS = 260;
  let aiPanelEl: any = null;
  let aiPanelCloseTimer: any = null;

  /** Keep the AI panel element across renders so open/close can slide it in and
   *  out from the right edge instead of snapping. */
  function syncAiPanel(contentBody: any, oldPanel: any, oldWasOpen: any) {
    if (aiPanelCloseTimer) { clearTimeout(aiPanelCloseTimer); aiPanelCloseTimer = null; }
    const open = !!(state.ai.prefs.enabled && state.ai.open);
    if (open) {
      const next = renderAiPanel();
      if (!next) { aiPanelEl = null; return; }
      aiPanelEl = next;
      contentBody.append(next);
      if (oldWasOpen) {
        next.classList.add("open");
      } else {
        void next.offsetWidth;
        next.classList.add("open");
      }
      return;
    }
    if (oldPanel && oldWasOpen) {
      aiPanelEl = oldPanel;
      oldPanel.classList.remove("closing");
      oldPanel.classList.add("open");
      contentBody.append(oldPanel);
      void oldPanel.offsetWidth;
      oldPanel.classList.remove("open");
      oldPanel.classList.add("closing");
      const closing = oldPanel;
      aiPanelCloseTimer = setTimeout(() => {
        closing.remove();
        if (aiPanelEl === closing) aiPanelEl = null;
        aiPanelCloseTimer = null;
      }, AI_PANEL_TRANSITION_MS);
      return;
    }
    aiPanelEl = null;
  }

  function aiPanelPlacement() {
    const setting = state.ai.prefs.panelPosition || "auto";
    return resolveAiPanelPlacement(setting, window.innerWidth);
  }

  function aiPanelWidth() {
    return clampAiPanelWidth(state.ai.panelWidth, window.innerWidth);
  }

  /** Keep the CSS width variable on :root so both the assistant panel and the
   *  docked page side panel can align to the same edge. */
  function syncAiPanelWidth(width = aiPanelWidth()) {
    document.documentElement.style.setProperty("--ai-panel-width", `${width}px`);
  }

  function refreshAiPlacement() {
    const appEl = document.querySelector("#app");
    if (appEl) (appEl as HTMLElement).dataset.aiPlacement = aiPanelPlacement();
    const width = aiPanelWidth();
    syncAiPanelWidth(width);
    const panel = document.querySelector(".ai-panel");
    if (panel) (panel as HTMLElement).style.setProperty("--ai-panel-width", `${width}px`);
  }

  function persistAiPanelWidth(panel: any, width: any) {
    const next = clampAiPanelWidth(width, window.innerWidth);
    state.ai.panelWidth = next;
    if (panel) panel.style.setProperty("--ai-panel-width", `${next}px`);
    syncAiPanelWidth(next);
    try { localStorage.setItem("baseless.aiPanelWidth", String(next)); } catch { /* ignore */ }
    return next;
  }

  function startAiPanelResize(panel: any, handle: any, down: any) {
    if (!panel || !handle || aiPanelPlacement() !== "right") return;
    if (down.pointerType === "mouse" && down.button !== 0) return;
    down.preventDefault();
    const startX = down.clientX;
    const startWidth = panel.getBoundingClientRect().width;
    panel.classList.add("resizing");
    try { handle.setPointerCapture(down.pointerId); } catch { /* pointer capture optional */ }
    const move = (ev: any) => {
      if (ev.pointerId !== down.pointerId) return;
      const next = clampAiPanelWidth(startWidth + (startX - ev.clientX), window.innerWidth);
      state.ai.panelWidth = next;
      panel.style.setProperty("--ai-panel-width", `${next}px`);
      syncAiPanelWidth(next);
    };
    const finish = (ev: any) => {
      if (ev.pointerId !== down.pointerId) return;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", finish);
      handle.removeEventListener("pointercancel", finish);
      try { handle.releasePointerCapture(down.pointerId); } catch { /* already released */ }
      panel.classList.remove("resizing");
      persistAiPanelWidth(panel, panel.getBoundingClientRect().width);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", finish);
  }

  function startAiSheetDrag(panel: any, handle: any, down: any) {
    if (!panel || !handle || aiPanelPlacement() !== "bottom") return;
    if (down.pointerType === "mouse" && down.button !== 0) return;
    down.preventDefault();
    const startY = down.clientY;
    const startHeight = panel.getBoundingClientRect().height;
    panel.classList.add("dragging");
    try { handle.setPointerCapture(down.pointerId); } catch { /* pointer capture optional */ }
    const move = (ev: any) => {
      if (ev.pointerId !== down.pointerId) return;
      const next = clampAiSheetHeight(startHeight + (startY - ev.clientY), window.innerHeight);
      panel.style.setProperty("--ai-sheet-height", `${next}px`);
    };
    const finish = (ev: any) => {
      if (ev.pointerId !== down.pointerId) return;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", finish);
      handle.removeEventListener("pointercancel", finish);
      try { handle.releasePointerCapture(down.pointerId); } catch { /* already released */ }
      panel.classList.remove("dragging");
      const height = panel.getBoundingClientRect().height;
      state.ai.sheetHeight = aiSheetHeightToFraction(height, window.innerHeight);
      panel.style.setProperty("--ai-sheet-height", `${(state.ai.sheetHeight * 100).toFixed(2)}vh`);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", finish);
  }

  /** Pending image attachments for the next user message (not yet sent). */
  function aiPendingAttachments(): any[] {
    if (!Array.isArray(state.ai.pendingAttachments)) state.ai.pendingAttachments = [];
    return state.ai.pendingAttachments;
  }

  function addAiAttachments(list: any[]) {
    const norm = normalizeAttachments(list);
    if (!norm.length) { showToast("Only image files can be attached"); return; }
    const cur = aiPendingAttachments();
    const room = Math.max(0, MAX_AI_ATTACHMENTS - cur.length);
    const added = norm.slice(0, room);
    if (norm.length > room) showToast(`At most ${MAX_AI_ATTACHMENTS} images per message`);
    cur.push(...added);
    render();
  }

  function removeAiAttachment(index: number) {
    const cur = aiPendingAttachments();
    if (index >= 0 && index < cur.length) cur.splice(index, 1);
    render();
  }

  function fileToDataUrl(file: any): Promise<string> {
    return new Promise((resolve) => {
      try {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => resolve("");
        reader.readAsDataURL(file);
      } catch { resolve(""); }
    });
  }

  async function attachAiFiles(files: any[]) {
    const images = (Array.isArray(files) ? files : [...(files || [])]).filter((f: any) => f && (String(f.type || "").startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(String(f.name || ""))));
    if (!images.length) return;
    const out = [];
    for (const f of images) {
      const url = await fileToDataUrl(f);
      const att = attachmentFromDataUrl(url, String(f.name || "image"));
      if (att) out.push(att);
    }
    if (!out.length) { showToast("Could not read the image"); return; }
    addAiAttachments(out);
  }

  async function attachAiImageFromPicker() {
    let r = null;
    try { r = await api.pickImage?.(); } catch (e: any) { r = { error: String((e && e.message) || e) }; }
    if (!r) return; // cancelled
    if (r.error) { showToast(String(r.error)); return; }
    const mime = mimeFromName(r.name) || "image/png";
    const att = attachmentFromBase64(r.base64, mime, r.name || "image");
    if (!att) { showToast("That image cannot be attached"); return; }
    addAiAttachments([att]);
  }

  /** Attach the images on the currently open page (or its selected blocks). */
  function aiPageImageAttachments(): Array<{ path: string; alt: string; dataUrl: string }> {
    const cur = state.selection && state.selection.kind === "page" ? state.selection : null;
    const blocks = cur && cur.data && Array.isArray(cur.data.blocks) ? cur.data.blocks : [];
    return imagePathsFromBlocks(blocks).map((x: any) => ({ path: x.path, alt: x.alt, dataUrl: attachmentUrl ? attachmentUrl(x.path) : "" }));
  }

  async function attachAiPageImages() {
    const imgs = aiPageImageAttachments().slice(0, MAX_AI_ATTACHMENTS);
    if (!imgs.length) { showToast("No images on the current page"); return; }
    const out = [];
    for (const img of imgs) {
      try {
        const res = await fetch(img.dataUrl);
        const blob = await res.blob();
        const file = new File([blob], String(img.path.split("/").pop() || "image"), { type: blob.type || mimeFromName(img.path) || "image/png" });
        const url = await fileToDataUrl(file);
        const att = attachmentFromDataUrl(url, img.alt || String(img.path.split("/").pop() || "image"));
        if (att) out.push(att);
      } catch { /* skip unreadable asset */ }
    }
    if (!out.length) { showToast("Could not read the page images"); return; }
    addAiAttachments(out);
  }

  function renderAiPanel() {
    if (!state.ai.prefs.enabled || !state.ai.open) return null;
    const p = state.ai.prefs;
    const chat = activeAiChat();
    const messages = chat && Array.isArray(chat.messages) ? chat.messages : [];
    const missing = [];
    if (p.needsKey && !p.hasApiKey) missing.push("an API key");
    if (p.needsBaseUrl && !p.baseUrl) missing.push("a base URL");
    if (p.isCli && !p.claudeCliAvailable) missing.push("Claude CLI on PATH");

    const header = el("div", { class: "ai-panel-head" },
      el("div", { class: "ai-panel-title" }, el("span", { class: "mi" }, "auto_awesome"), "Assistant"),
      el("div", { class: "ai-panel-actions" },
        el("button", { class: "ai-icon-btn", type: "button", title: `New chat (${formatShortcut("Shift+N", platform)})`, "aria-label": "New chat", onclick: () => startNewAiChat() }, "+"),
        el("button", { class: "ai-icon-btn", type: "button", title: `Close assistant (${formatShortcut("Shift+A", platform)})`, "aria-label": "Close assistant", onclick: () => toggleAiPanel(false) }, "×"),
      ),
    );
    const modeInfo = aiModeInfo(state.ai.mode);
    const msgHost = el("div", { class: "ai-messages", role: "log", "aria-live": "polite" });
    if (!messages.length && !state.ai.busy) {
      msgHost.append(el("div", { class: "ai-empty" },
        el("div", { class: "ai-empty-icon mi" }, "auto_awesome"),
        el("p", {}, "Ask me to find, create or update anything in this workspace. Use Plan to explore, Build to make changes, or Web to research the internet (Shift+Tab cycles modes)."),
        el("p", { class: "form-hint" }, "Chats are saved on this computer and never synced to Git; messages are sent to your selected AI provider while you chat."),
      ));
    }
    for (const msg of messages) {
      const node = renderAiMessage(msg);
      if (node) msgHost.append(node);
    }
    if (state.ai.pendingConfirm) msgHost.append(renderAiConfirmCard());
    if (state.ai.busy) {
      msgHost.append(el("div", { class: "ai-thinking" },
        el("span", { class: "git-spinner", "aria-hidden": "true" }),
        el("span", {}, state.ai.pendingConfirm ? "Waiting for your confirmation…" : "Thinking…"),
      ));
    }
    if (state.ai.error) msgHost.append(el("div", { class: "ai-error", role: "alert" }, state.ai.error));

    const input = el("textarea", {
      class: "ai-input", rows: "2",
      placeholder: missing.length ? `Configure AI in Settings → AI (${missing.join(", ")})` : "Ask the assistant… (Enter to send, Shift+Enter for a new line)",
      disabled: state.ai.busy ? "" : null,
    });
    input.value = state.ai.draft || "";
    input.addEventListener("input", () => { state.ai.draft = input.value; });
    input.addEventListener("keydown", (e: any) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendAiMessage(input.value); }
    });
    // Attach images: paste, drop or the attach button.
    input.addEventListener("paste", (e: any) => {
      const files = [...((e.clipboardData && e.clipboardData.files) || [])].filter((f: any) => String(f.type || "").startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      void attachAiFiles(files);
    });
    const fileInput = el("input", { type: "file", accept: "image/*", multiple: "multiple", class: "ai-attach-file-input", "aria-hidden": "true", tabindex: "-1" });
    fileInput.style.display = "none";
    fileInput.addEventListener("change", () => { void attachAiFiles([...fileInput.files]); fileInput.value = ""; });
    const pendingAtts = aiPendingAttachments();
    const pageImages = aiPageImageAttachments();
    const canSend = !state.ai.busy && !!(String(state.ai.draft || "").trim() || pendingAtts.length);
    const sendBtn = el("button", { class: "ai-send-btn primary", type: "button", disabled: canSend ? null : "", onclick: () => sendAiMessage(input.value) }, "Send");
    const attachRow = el("div", { class: "ai-composer-attach-row" },
      fileInput,
      el("button", {
        class: "ai-attach-btn", type: "button", title: "Attach an image (or paste one into the message)",
        disabled: state.ai.busy ? "" : null, "aria-label": "Attach image",
        onclick: () => { void attachAiImageFromPicker(); },
      }, el("span", { class: "mi", "aria-hidden": "true" }, "attach_file"), el("span", { class: "ai-attach-label" }, "Image")),
      pageImages.length
        ? el("button", {
            class: "ai-attach-btn ai-attach-page-images", type: "button",
            title: `Attach the images on this page (${pageImages.length})`,
            disabled: state.ai.busy ? "" : null,
            onclick: () => { void attachAiPageImages(); },
          }, el("span", { class: "mi", "aria-hidden": "true" }, "photo_library"), el("span", { class: "ai-attach-label" }, `Page images (${pageImages.length})`))
        : null,
    );
    const attChips = pendingAtts.length ? el("div", { class: "ai-composer-attachments" },
      ...pendingAtts.map((att: any, i: number) => el("span", { class: "ai-attachment-chip", title: att.name || "image" },
        el("img", { class: "ai-attachment-thumb", src: attachmentDataUrl(att), alt: att.name || "Attached image" }),
        el("span", { class: "ai-attachment-name" }, att.name || "image"),
        el("button", { class: "ai-attachment-remove", type: "button", title: "Remove image", "aria-label": `Remove ${att.name || "image"}`, onclick: () => removeAiAttachment(i) }, "×"),
      )),
    ) : null;
    const composer = el("div", { class: "ai-composer" },
      missing.length ? el("div", { class: "ai-config-warning" },
        `AI needs ${missing.join(" and ")}.`,
        el("button", { class: "small-btn", type: "button", onclick: () => { state.ai.open = false; openSettings({ tab: "ai" }); } }, "Open AI settings"),
      ) : null,
      attChips,
      input,
      el("div", { class: "ai-composer-actions" },
        el("div", { class: "ai-composer-left" },
          renderAiModeControl(modeInfo),
          renderAiChatHistoryControl(),
          attachRow,
        ),
        sendBtn,
      ),
    );
    composer.addEventListener("dragover", (e: any) => { if (e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files")) { e.preventDefault(); composer.classList.add("ai-drop-target"); } });
    composer.addEventListener("dragleave", () => composer.classList.remove("ai-drop-target"));
    composer.addEventListener("drop", (e: any) => {
      e.preventDefault();
      composer.classList.remove("ai-drop-target");
      const files = [...((e.dataTransfer && e.dataTransfer.files) || [])];
      if (files.length) void attachAiFiles(files);
    });
    const sheetHeight = Number.isFinite(state.ai.sheetHeight) ? state.ai.sheetHeight : AI_SHEET_DEFAULT_FRACTION;
    const panelWidth = aiPanelWidth();
    syncAiPanelWidth(panelWidth);
    const resizeHandle = el("div", {
      class: "ai-panel-resizer",
      role: "separator",
      "aria-orientation": "vertical",
      "aria-label": "Drag to resize assistant",
      tabindex: "0",
      title: "Drag to resize · double-click to reset",
    });
    const dragHandle = el("div", {
      class: "ai-sheet-handle",
      role: "separator",
      "aria-orientation": "horizontal",
      "aria-label": "Drag to resize assistant",
      tabindex: "0",
      title: "Drag to resize",
    }, el("span", { class: "ai-sheet-grip", "aria-hidden": "true" }));
    const panel = el("aside", {
      class: "ai-panel",
      "aria-label": "Assistant",
      style: `--ai-panel-width: ${panelWidth}px; --ai-sheet-height: ${(sheetHeight * 100).toFixed(2)}vh`,
    },
      resizeHandle,
      dragHandle,
      header,
      el("div", { class: "ai-context-bar" }, el("span", { class: "mi" }, "my_location"), `Context: ${aiContextLabel(aiContextSnapshot())}`),
      isElementPrivate(state.selection.data) ? el("div", { class: "ai-private-note" }, el("span", { class: "mi" }, "visibility_off"), "Private item — hidden from the assistant and not included in context.") : null,
      msgHost,
      composer,
    );
    resizeHandle.addEventListener("pointerdown", (e: any) => startAiPanelResize(panel, resizeHandle, e));
    resizeHandle.addEventListener("dblclick", () => persistAiPanelWidth(panel, AI_PANEL_DEFAULT_WIDTH));
    resizeHandle.addEventListener("keydown", (e: any) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (aiPanelPlacement() !== "right") return;
      e.preventDefault();
      const delta = e.key === "ArrowLeft" ? 24 : -24;
      const next = clampAiPanelWidth(panel.getBoundingClientRect().width + delta, window.innerWidth);
      persistAiPanelWidth(panel, next);
    });
    dragHandle.addEventListener("pointerdown", (e: any) => startAiSheetDrag(panel, dragHandle, e));
    dragHandle.addEventListener("keydown", (e: any) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      if (aiPanelPlacement() !== "bottom") return;
      e.preventDefault();
      const delta = e.key === "ArrowUp" ? 40 : -40;
      const next = clampAiSheetHeight(panel.getBoundingClientRect().height + delta, window.innerHeight);
      state.ai.sheetHeight = aiSheetHeightToFraction(next, window.innerHeight);
      panel.style.setProperty("--ai-sheet-height", `${(state.ai.sheetHeight * 100).toFixed(2)}vh`);
    });
    return panel;
  }

  function aiProviderMessages(chat: any) {
    return (chat.messages || []).map((m: any) => {
      if (m.role === "assistant") {
        return {
          role: "assistant",
          content: m.content || "",
          toolCalls: (m.toolCalls || []).map((tc: any) => ({ id: tc.id, name: tc.name, arguments: tc.arguments || {} })),
        };
      }
      if (m.role === "tool") {
        return { role: "tool", toolCallId: m.toolCallId || "", name: m.name || "", content: m.content || "", isError: m.ok === false || m.denied === true };
      }
      const atts = normalizeAttachments(m.attachments);
      return { role: "user", content: m.content || "", ...(atts.length ? { attachments: atts } : {}) };
    });
  }

  async function sendAiMessage(raw: any) {
    const text = String(raw ?? state.ai.draft ?? "").trim();
    const attachments = normalizeAttachments(aiPendingAttachments());
    if ((!text && !attachments.length) || state.ai.busy) return;
    if (!state.ai.prefs.enabled) {
      openSettings({ tab: "ai" });
      return;
    }
    const chat = ensureActiveAiChat();
    const now = new Date().toISOString();
    if (!chat.title || chat.title === "New chat") {
      const seed = text || attachments.map((a: any) => a.name || "Image").join(", ") || "Image chat";
      chat.title = seed.length > 60 ? `${seed.slice(0, 59)}…` : seed;
    }
    chat.messages.push({ role: "user", content: text, ...(attachments.length ? { attachments } : {}) });
    chat.updatedAt = now;
    state.ai.draft = "";
    state.ai.pendingAttachments = [];
    state.ai.error = "";
    state.ai.busy = true;
    persistAiChats();
    render();
    try {
      await runAiAgent(chat);
    } catch (e: any) {
      state.ai.error = String((e && e.message) || e);
    } finally {
      if (state.ai.pendingConfirm) {
        const pending = state.ai.pendingConfirm;
        state.ai.pendingConfirm = null;
        pending.resolve(false);
      }
      state.ai.busy = false;
      chat.updatedAt = new Date().toISOString();
      persistAiChats();
      render();
    }
  }

  async function runAiAgent(chat: any) {
    const maxSteps = 24;
    const mode = normalizeAiMode(state.ai.mode);
    for (let step = 0; step < maxSteps; step++) {
      const context = aiContextSnapshot();
      let r = null;
      try {
        r = await api.aiChat?.({ messages: aiProviderMessages(chat), context, mode });
      } catch (e: any) {
        r = { ok: false, error: String((e && e.message) || e) };
      }
      if (!r || !r.ok) {
        state.ai.error = (r && r.error) || "AI request failed";
        return;
      }
      const content = typeof r.content === "string" ? r.content.trim() : "";
      const toolCalls = (Array.isArray(r.toolCalls) ? r.toolCalls : [])
        .map((tc: any, i: any) => ({
          id: String(tc && tc.id ? tc.id : `call_${step}_${i}`),
          name: String(tc && tc.name ? tc.name : ""),
          arguments: tc && tc.arguments && typeof tc.arguments === "object" && !Array.isArray(tc.arguments) ? tc.arguments : {},
        }))
        .filter((tc: any) => tc.name);
      if (content || toolCalls.length) {
        chat.messages.push({ role: "assistant", content, ...(toolCalls.length ? { toolCalls } : {}) });
        chat.updatedAt = new Date().toISOString();
        persistAiChats();
        render();
      }
      if (!toolCalls.length) return;
      for (const tc of toolCalls) {
        let blocked = "";
        if (!aiModeAllowsTool(mode, tc.name)) {
          if (tc.name === "web_search" || tc.name === "web_fetch") {
            blocked = `${aiModeInfo(mode).label} mode does not include web access; ${tc.name} is not allowed. Switch to Web mode (Shift+Tab) for internet research.`;
          } else if (mode === "plan" || mode === "web") {
            blocked = `${aiModeInfo(mode).label} mode is read-only; ${tc.name} is not allowed. Switch to Build mode (Shift+Tab) to make changes.`;
          } else {
            blocked = `Tool ${tc.name} is not allowed in ${aiModeInfo(mode).label} mode.`;
          }
        } else if (mode === "web" && tc.name === "update_page" && !aiWebPageWriteAllowed(tc.arguments, context)) {
          blocked = "Web mode can only update the currently open page. Open the target page first, or switch to Build mode (Shift+Tab) for other changes.";
        } else if (mode === "web" && ["create_database", "add_column", "add_row"].includes(tc.name) && !aiWebDatabaseWriteAllowed(tc.name, tc.arguments)) {
          blocked = "Web mode can only add columns and rows to a database it just created in this chat. Use create_database with columns and rows for a new database, or switch to Build mode (Shift+Tab) for existing databases.";
        } else if (mode === "web" && tc.name === "create_drawing" && !aiWebDrawingAllowed(tc.arguments, context)) {
          blocked = "Web mode can only add a drawing to the currently open page. Open the target page first, or switch to Build mode (Shift+Tab) for other pages.";
        }
        if (blocked) {
          chat.messages.push({
            role: "tool", toolCallId: tc.id, name: tc.name, arguments: tc.arguments,
            content: JSON.stringify({ ok: false, denied: true, error: blocked }),
            ok: false, denied: true,
          });
          chat.updatedAt = new Date().toISOString();
          persistAiChats();
          render();
          continue;
        }
        let allowed = true;
        if (toolRequiresConfirmation(tc.name, tc.arguments) && !aiImageHostAllowedForCall(chat, tc)) {
          const decision: any = await requestAiConfirmation(tc);
          if (decision === "host") { rememberAiImageHost(chat, tc.arguments && tc.arguments.url); allowed = true; }
          else allowed = decision === true;
        }
        if (!allowed) {
          chat.messages.push({
            role: "tool", toolCallId: tc.id, name: tc.name, arguments: tc.arguments,
            content: JSON.stringify({ ok: false, denied: true, error: "The user denied this action." }),
            ok: false, denied: true,
          });
          chat.updatedAt = new Date().toISOString();
          persistAiChats();
          render();
          continue;
        }
        let result;
        try {
          result = await executeAiTool(tc.name, tc.arguments, mode);
        } catch (e: any) {
          result = { ok: false, error: String((e && e.message) || e) };
        }
        chat.messages.push({
          role: "tool", toolCallId: tc.id, name: tc.name, arguments: tc.arguments,
          content: clipAiText(JSON.stringify(result ?? { ok: true }), 60000),
          ok: !(result && result.ok === false), denied: false,
        });
        chat.updatedAt = new Date().toISOString();
        persistAiChats();
        render();
      }
    }
    state.ai.error = `Stopped after ${maxSteps} assistant steps to avoid an endless loop.`;
  }

  /** Web mode: update_page is limited to the page that is open right now. */
  function aiWebPageWriteAllowed(args: any = {}, context: any = null) {
    const a = args && typeof args === "object" ? args : {};
    const cur = (context || aiContextSnapshot())?.current;
    return !!cur && cur.kind === "page" && !!cur.id && String(a.id || "") === String(cur.id);
  }

  const aiWebImageCache = new Map();
  const aiWebCreatedDatabaseKeys = new Set();

  function aiWebDatabaseKey(id: any) {
    return `${state.root || ""}::${String(id || "")}`;
  }

  function rememberAiWebDatabase(id: any) {
    if (!id) return;
    if (aiWebCreatedDatabaseKeys.size >= 200) aiWebCreatedDatabaseKeys.clear();
    aiWebCreatedDatabaseKeys.add(aiWebDatabaseKey(id));
  }

  /** Web mode may add an inline drawing only to the page that is open right now. */
  function aiWebDrawingAllowed(args: any = {}, context: any = null) {
    const a = args && typeof args === "object" ? args : {};
    const cur = (context || aiContextSnapshot())?.current;
    if (!cur || cur.kind !== "page" || !cur.id) return false;
    const pageId = String(a.pageId || cur.id);
    return pageId === String(cur.id);
  }

  /** Web mode may create a new database and then add columns/rows to that new database only. */
  function aiWebDatabaseWriteAllowed(name: any, args: any = {}) {
    if (name === "create_database") return true;
    if (name !== "add_column" && name !== "add_row") return false;
    const a = args && typeof args === "object" ? args : {};
    const tableId = String(a.tableId || "");
    return !!tableId && aiWebCreatedDatabaseKeys.has(aiWebDatabaseKey(tableId));
  }

  /** Download remote markdown image lines into workspace assets for Web mode page writes. */
  async function materializeAiPageImages(markdown: any, { max = 12, fetchImage = null, confirm = null }: any = {}) {
    const source = String(markdown ?? "");
    const images = extractRemoteImageLines(source, { max });
    if (!images.length) return { markdown: source, saved: [], failed: [] };
    const imageFetch = fetchImage || ((payload: any) => api.aiWebImage?.(payload));
    const replacements = [];
    const saved = [];
    const failed = [];
    const imagesAllowed = canAddImages();
    const chat = activeAiChat();
    for (const image of images) {
      const alt = String(image.alt || "image").replace(/[\[\]\r\n]+/g, " ").replace(/\s+/g, " ").trim() || "image";
      try {
        if (!imagesAllowed) throw new Error("Images are disabled in this workspace");
        const cacheKey = `${state.root || ""}::${image.url}`;
        const cached = aiWebImageCache.get(cacheKey);
        if (cached) {
          replacements.push({ line: image.line, markdown: (formatImageLine as any)({ alt, path: cached.path }) });
          saved.push({ line: image.line, alt, url: image.url, path: cached.path, cached: true });
          continue;
        }
        // Downloading an image from the internet needs the user's permission
        // (per image; allowing the site covers the rest of this chat).
        const confirmed = confirm ? await confirm(image) : await confirmAiImageDownload(chat, image.url, alt);
        if (!confirmed) throw new Error("The user denied downloading this image");
        let r = null;
        try { r = await imageFetch?.({ url: image.url }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
        if (!r || !r.ok) throw new Error((r && r.error) || "Image download failed");
        const img = r.image || r;
        if (!img || !img.base64) throw new Error("Image download returned no data");
        const processed = await compressImageForStorage(img.name || "image.png", img.base64, img.contentType || "");
        const st = await aiRequest("store_asset", { filename: processed.name || "image.webp", data_base64: processed.base64 });
        if (!st.ok) throw new Error(st.error || "Could not store image");
        if (aiWebImageCache.size >= 120) aiWebImageCache.clear();
        aiWebImageCache.set(cacheKey, { path: st.result.path });
        replacements.push({ line: image.line, markdown: (formatImageLine as any)({ alt, path: st.result.path }) });
        saved.push({ line: image.line, alt, url: image.url, path: st.result.path });
      } catch (e: any) {
        failed.push({ url: image.url, error: String((e && e.message) || e) });
        replacements.push({ line: image.line, markdown: `[${alt}](${image.url})` });
      }
    }
    return { markdown: replaceRemoteImageLines(source, replacements), saved, failed };
  }

  function openArticleClarifyDialog(page: any): Promise<any> {
    return new Promise((resolve: any) => {
      const overlay = el("div", { class: "confirm-overlay article-clarify-overlay" });
      const close = (v: any) => { overlay.remove(); resolve(v); };
      const titleInput = el("input", { class: "form-input", type: "text", value: page && page.title ? String(page.title) : articleTitle(page) });
      const textArea = el("textarea", { class: "form-input article-clarify-text", rows: "12" });
      textArea.value = page && page.content ? String(page.content) : "";
      const error = el("div", { class: "form-warning", role: "alert" });
      const confirm = () => {
        if (!textArea.value.trim()) { error.textContent = "Enter the text to pull from the page."; textArea.focus(); return; }
        close({ title: titleInput.value.trim() || articleTitle(page), content: textArea.value });
      };
      overlay.append(el("div", { class: "confirm-dialog article-clarify-dialog", role: "dialog", "aria-label": "What to pull from the website" },
        el("h3", {}, "What should we pull?"),
        el("p", { class: "form-hint" }, "Baseless could not clearly identify the article on this page. Edit or choose the text to pull from the website."),
        el("label", { class: "form-label" }, "Page title", titleInput),
        el("label", { class: "form-label" }, "Article text", textArea),
        error,
        el("div", { class: "form-actions" },
          el("button", { class: "small-btn", type: "button", onclick: () => close(null) }, "Cancel"),
          el("button", { class: "small-btn primary", type: "button", onclick: confirm }, "Pull article"),
        ),
      ));
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(null); });
      document.body.append(overlay);
      requestAnimationFrame(() => titleInput.focus());
    });
  }

  async function pullArticlePage(page: any, { titleOverride = "", contentOverride = null }: any = {}) {
    const title = String(titleOverride || articleTitle(page)).trim() || "Web article";
    const data = { ...(page || {}), content: contentOverride != null ? contentOverride : (page && page.content) || "" };
    const initial = convertMarkdownTables(articleMarkdown(data)).markdown;
    const mat = await materializeAiPageImages(initial, { max: 20, fetchImage: (payload: any) => api.webArticleImage?.(payload) });
    const cr = await api.request("create", { kind: "page", title });
    if (!cr || !cr.ok) throw new Error((cr && cr.error) || "Could not create page");
    const id = cr.result.id;
    const sv = await savePageRequest( { id, title, body: mat.markdown });
    if (!sv || !sv.ok) throw new Error((sv && sv.error) || "Could not save article page");
    await reload();
    await openElement("page", id);
    const imgNote = mat.saved.length
      ? ` with ${mat.saved.length} image${mat.saved.length === 1 ? "" : "s"}`
      : "";
    const failNote = mat.failed.length ? ` (${mat.failed.length} image${mat.failed.length === 1 ? "" : "s"} failed)` : "";
    showToast(`Pulled article${imgNote}${failNote}`);
  }

  /** Power-menu action: ask for a URL, fetch the article page and pull it (with images). */
  function openPullArticleDialog() {
    if (workspaceReadonly()) { showToast("Workspace is read-only"); return; }
    const overlay = el("div", { class: "confirm-overlay article-pull-overlay" });
    const urlInput = el("input", { class: "form-input article-url-input", type: "url", placeholder: "https://example.com/article", autocomplete: "off" });
    const error = el("div", { class: "form-warning", role: "alert" });
    const status = el("div", { class: "form-hint article-pull-status", role: "status" });
    const close = () => overlay.remove();
    const submitBtn = el("button", { class: "small-btn primary", type: "button" }, "Fetch article");
    const submit = async () => {
      error.textContent = "";
      const url = normalizeArticleUrl(urlInput.value);
      if (!url) { error.textContent = "Enter an http(s) URL."; urlInput.focus(); return; }
      submitBtn.disabled = true;
      status.textContent = "Fetching article…";
      let r = null;
      try { r = await api.webArticleFetch?.({ url, maxChars: 50000 }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) {
        error.textContent = (r && r.error) || "Could not fetch that page.";
        status.textContent = "";
        submitBtn.disabled = false;
        return;
      }
      const page = r.page || {};
      close();
      // Ask what to pull when the fetched page is not clearly a single article.
      let titleOverride = "";
      let contentOverride = null;
      if (articleNeedsClarification(page)) {
        const clarified = await openArticleClarifyDialog(page);
        if (!clarified) return;
        titleOverride = clarified.title;
        contentOverride = clarified.content;
      }
      try {
        await pullArticlePage(page, { titleOverride, contentOverride });
      } catch (e: any) {
        showToast(String((e && e.message) || e));
      }
    };
    submitBtn.addEventListener("click", () => { void submit(); });
    urlInput.addEventListener("keydown", (e: any) => {
      if (e.key === "Enter") { e.preventDefault(); void submit(); }
      if (e.key === "Escape") { e.preventDefault(); close(); }
    });
    overlay.append(el("div", { class: "confirm-dialog article-pull-dialog", role: "dialog", "aria-label": "Pull article from URL" },
      el("h3", {}, "Pull article from URL"),
      el("p", { class: "form-hint" }, "Paste the URL of an article. Baseless fetches only that page (not the whole site), keeps the article text and downloads its images."),
      el("label", { class: "form-label" }, "Article URL", urlInput),
      status,
      error,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        submitBtn,
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    requestAnimationFrame(() => urlInput.focus());
  }

  /** Every request made on behalf of the built-in assistant excludes private items. */
  function aiRequest(cmd: any, args: any = {}) {
    return api.request(cmd, { ...(args && typeof args === "object" ? args : {}), exclude_private: true });
  }

  async function aiCoreMutate(cmd: any, args: any = {}) {
    const r = await aiRequest(cmd, args || {});
    if (!r || !r.ok) return { ok: false, error: (r && r.error) || `${cmd} failed` };
    await reload();
    return { ok: true, result: r.result };
  }

  async function executeAiTool(name: any, args: any = {}, mode: any = "") {
    const a = args && typeof args === "object" ? args : {};
    switch (name) {
      case "read_feature_guide": {
        const topics = Array.isArray(a.topics) ? a.topics : (typeof a.topic === "string" ? [a.topic] : []);
        if (!topics.length) {
          return {
            ok: true,
            available_topics: AI_FEATURE_GUIDE_TOPICS.map((t: any) => ({ id: t.id, title: t.title, summary: t.summary })),
          };
        }
        const guide = featureGuideFor(topics);
        if (!guide.sections.length) {
          return {
            ok: false,
            error: `Unknown feature guide topic${guide.unknown.length === 1 ? "" : "s"}: ${guide.unknown.join(", ")}.`,
            available_topics: AI_FEATURE_GUIDE_TOPICS.map((t: any) => t.id),
          };
        }
        return {
          ok: true,
          guides: guide.sections.map((s: any) => ({ id: s.id, title: s.title, content: s.content })),
          ...(guide.unknown.length ? { unknown: guide.unknown } : {}),
        };
      }
      case "check_quiz": {
        const id = String(a.id || "").trim();
        if (!id) return { ok: false, error: "id is required" };
        const r = await aiRequest("page", { id });
        if (!r.ok) return { ok: false, error: r.error };
        const check = checkQuizPage(r.result || {});
        return { ok: true, id, title: r.result?.title || "", ...check };
      }
      case "read_logs": {
        let r = null;
        try {
          r = await api.logsRead?.({
            levels: a.level === "error" || a.level === "warn" ? a.level : "all",
            days: a.days,
            limit: Math.max(1, Math.min(500, Number(a.limit) || 100)),
            query: a.query || "",
          });
        } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
        if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Could not read logs" };
        return { ok: true, dir: r.dir || "", total: r.total || 0, entries: r.entries || [] };
      }
      case "list_workspace": {
        const [w, s, l, t] = await Promise.all([
          aiRequest("workspace_info", {}),
          aiRequest("sidebar", {}),
          aiRequest("library", {}),
          aiRequest("tables", {}),
        ]);
        return {
          ok: true,
          workspace: w.ok ? w.result : null,
          sidebar: s.ok ? s.result.elements : [],
          library: l.ok ? l.result.elements : [],
          tables: t.ok ? t.result.tables : [],
        };
      }
      case "read_page": {
        const r = await aiRequest("page", { id: a.id });
        return r.ok ? { ok: true, page: r.result } : { ok: false, error: r.error };
      }
      case "read_database": {
        const limit = Math.min(200, Math.max(1, Number(a.limit) || 100));
        const params = a.viewId
          ? { tableId: a.tableId, viewId: a.viewId, limit }
          : { tableId: a.tableId, raw: true, limit };
        const r = await aiRequest("table", params);
        return r.ok ? { ok: true, database: r.result } : { ok: false, error: r.error };
      }
      case "search_workspace": {
        const r = await aiRequest("search", { query: String(a.query || ""), limit: Math.min(100, Math.max(1, Number(a.limit) || 20)) });
        return r.ok ? { ok: true, results: r.result.results || [] } : { ok: false, error: r.error };
      }
      case "query_sql": {
        const sql = String(a.sql || "").trim();
        if (!/^(select|with|explain)\b/i.test(sql)) return { ok: false, error: "Only read-only SELECT, WITH or EXPLAIN queries are allowed." };
        const r = await aiRequest("query", { sql });
        return r.ok ? { ok: true, ...r.result } : { ok: false, error: r.error };
      }
      case "web_search": {
        let r = null;
        try { r = await api.aiWebSearch?.({ query: String(a.query || ""), limit: a.limit }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
        if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Web search failed" };
        return { ok: true, query: r.query || String(a.query || ""), results: Array.isArray(r.results) ? r.results : [] };
      }
      case "web_fetch": {
        let r = null;
        try { r = await api.aiWebFetch?.({ url: String(a.url || ""), maxChars: a.maxChars }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
        if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Could not fetch page" };
        return { ok: true, page: r.page || null };
      }
      case "web_image": {
        const url = String(a.url || "").trim();
        if (!/^https?:\/\//i.test(url)) return { ok: false, error: "url must be an http(s) URL" };
        if (!canAddImages()) return { ok: false, error: "Images are disabled in this workspace" };
        const alt = String(a.alt || "").trim();
        const cacheKey = `${state.root || ""}::${url}`;
        const cached = aiWebImageCache.get(cacheKey);
        if (cached) return { ok: true, path: cached.path, url, name: cached.name || "", ...(alt ? { alt } : {}), cached: true };
        let r = null;
        try { r = await api.aiWebImage?.({ url }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
        if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Image download failed" };
        const img = r.image || r;
        if (!img || !img.base64) return { ok: false, error: "Image download returned no data" };
        const processed = await compressImageForStorage(img.name || "image.png", img.base64, img.contentType || "");
        const st = await aiRequest("store_asset", { filename: processed.name || "image.webp", data_base64: processed.base64 });
        if (!st.ok) return { ok: false, error: st.error || "Could not store image" };
        const path = st.result.path;
        if (aiWebImageCache.size >= 120) aiWebImageCache.clear();
        aiWebImageCache.set(cacheKey, { path, name: img.name || "" });
        await reload();
        return { ok: true, path, url, name: img.name || "", ...(alt ? { alt } : {}) };
      }
      case "set_cover": {
        const kind = a.kind === "database" ? "database" : a.kind === "page" ? "page" : "";
        if (!kind) return { ok: false, error: "kind must be page or database" };
        const id = String(a.id || "").trim();
        if (!id) return { ok: false, error: "id is required" };
        const cover = a.cover === null || a.cover === undefined || a.cover === "" ? null : String(a.cover);
        const reqArgs: any = { kind, id, cover };
        if (a.cover_pos !== undefined && a.cover_pos !== null && a.cover_pos !== "") reqArgs.cover_pos = Math.max(0, Math.min(100, Math.round(Number(a.cover_pos) || 0)));
        const r = await aiRequest("set_cover", reqArgs);
        if (!r.ok) return { ok: false, error: r.error };
        await reload();
        return { ok: true, kind, id, cover };
      }
      case "open_item": {
        if (a.kind === "page" || a.kind === "database") {
          if (!a.id) return { ok: false, error: "id is required for page/database" };
          const check = a.kind === "page"
            ? await aiRequest("page", { id: a.id })
            : await aiRequest("table", { tableId: a.id, raw: true, limit: 1 });
          if (!check.ok) return { ok: false, error: check.error };
          await openElement(a.kind, a.id, { newTab: false });
          return { ok: true, opened: { kind: a.kind, id: a.id } };
        }
        if (a.kind === "library") { await openLibrary(); return { ok: true, opened: { kind: "library" } }; }
        if (a.kind === "settings") {
          openSettings({ tab: a.tab ? String(a.tab) : null });
          return { ok: true, opened: { kind: "settings", tab: state.settingsTab } };
        }
        if (a.kind === "workspace") {
          openWorkspaceView();
          return { ok: true, opened: { kind: "workspace" } };
        }
        return { ok: false, error: "Unknown view kind." };
      }
      case "create_page": {
        const cr = await aiRequest("create", { kind: "page", title: String(a.title || "Untitled"), parent_id: a.parentId || null });
        if (!cr.ok) return { ok: false, error: cr.error };
        const id = cr.result.id;
        if (typeof a.markdown === "string" || (a.properties && typeof a.properties === "object")) {
          const pageMarkdown = typeof a.markdown === "string" ? convertMarkdownTables(a.markdown).markdown : "";
          const save = await aiRequest("save_page", {
            id, title: String(a.title || "Untitled"), body: pageMarkdown,
            ...(a.properties && typeof a.properties === "object" ? { properties: a.properties } : {}),
          });
          if (!save.ok) return { ok: false, error: save.error, id };
        }
        if (a.section) await aiRequest("set_element_section", { kind: "page", id, section: String(a.section) });
        await reload();
        return { ok: true, id, title: a.title, path: cr.result.path };
      }
      case "update_page": {
        const pr = await aiRequest("page", { id: a.id });
        if (!pr.ok) return { ok: false, error: pr.error };
        const cur = pr.result;
        const updateMode = a.mode === "replace" ? "replace" : "append";
        let markdown = typeof a.markdown === "string" ? a.markdown : null;
        if (markdown !== null) markdown = convertMarkdownTables(markdown).markdown;
        let imageResult = null;
        if (markdown !== null && mode === "web") {
          imageResult = await materializeAiPageImages(markdown);
          markdown = imageResult.markdown;
        }
        let body = String(cur.body || "");
        if (markdown !== null) {
          if (updateMode === "replace") body = markdown;
          else if (markdown.trim()) body = body.trim() ? `${body.replace(/\s+$/, "")}\n\n${markdown.replace(/^\s+/, "")}` : markdown;
        }
        const title = a.title != null ? String(a.title) : String(cur.title || "");
        const sp = await aiRequest("save_page", {
          id: a.id, title, body,
          ...(a.properties && typeof a.properties === "object" ? { properties: a.properties } : {}),
        });
        if (!sp.ok) return { ok: false, error: sp.error };
        await reload();
        return {
          ok: true, id: a.id, title, mode: updateMode,
          ...(imageResult ? { images: { saved: imageResult.saved, failed: imageResult.failed } } : {}),
        };
      }
      case "create_drawing": {
        const context = aiContextSnapshot();
        const pageId = String(a.pageId || (context?.current?.kind === "page" ? context.current.id : "")).trim();
        if (!pageId) return { ok: false, error: "pageId is required (or open a page to draw on)" };
        const pr = await aiRequest("page", { id: pageId });
        if (!pr.ok) return { ok: false, error: pr.error };
        const cur = pr.result;
        const built = buildAiDrawing({
          title: a.title,
          nodes: a.nodes,
          connections: a.connections,
          fullWidth: a.fullWidth,
          grid: a.grid,
        });
        if (!built.nodeCount) return { ok: false, error: "at least one node is required" };
        const block = "```baseless-drawing\n" + serializeDrawingBlock(built.scene) + "\n```";
        const existing = String(cur.body || "").replace(/\s+$/, "");
        const body = existing ? `${existing}\n\n${block}\n` : `${block}\n`;
        const sp = await aiRequest("save_page", { id: pageId, title: String(cur.title || ""), body });
        if (!sp.ok) return { ok: false, error: sp.error };
        await reload();
        return {
          ok: true,
          id: pageId,
          pageId,
          title: cur.title || "",
          drawing: {
            nodes: built.nodeCount,
            connections: built.connectionCount,
            elements: built.scene.elements.length,
            fullWidth: built.scene.full_width === true,
          },
          ...(built.skippedConnections.length ? { skipped_connections: built.skippedConnections } : {}),
        };
      }
      case "create_database": {
        const plan = normalizeDatabasePlan({
          titleColumnLabel: a.titleColumnLabel,
          columns: a.columns,
          rows: a.rows,
        });
        const dbTitle = String(a.title || "Untitled database");
        const cr = await aiRequest("create", { kind: "database", title: dbTitle, parent_id: a.parentId || null });
        if (!cr.ok) return { ok: false, error: cr.error };
        const tableId = cr.result.id;
        if (mode === "web") rememberAiWebDatabase(tableId);
        // `create` writes the table segment; ingest it before querying the title
        // column and adding columns/rows through the live read model.
        await aiRequest("ingest", {});
        const warnings = [];
        if (plan.titleColumnLabel) {
          const t = await aiRequest("table", { tableId, raw: true, limit: 1 });
          const defs = t.ok && t.result ? (t.result.column_defs || []) : [];
          const titleCol = defs.find((c: any) => c.key === "title");
          if (titleCol && titleCol.id) {
            const ur = await aiRequest("update_column", { columnId: titleCol.id, label: plan.titleColumnLabel });
            if (!ur.ok) warnings.push(`title column label: ${ur.error}`);
          } else {
            warnings.push("could not find title column");
          }
        }
        const createdColumns = [];
        const failedColumns = [];
        for (const col of plan.columns) {
          const r = await aiRequest("add_column", {
            tableId, key: col.key, label: col.label, field_type: col.field_type, config: col.config,
          });
          if (!r.ok) {
            failedColumns.push({ key: col.key, label: col.label, error: r.error });
            continue;
          }
          createdColumns.push({ id: r.result?.id || null, key: col.key, label: col.label, type: col.type, config: col.config });
        }
        const createdRows = [];
        const failedRows = [];
        for (const fields of plan.rows) {
          const r = await aiRequest("add_row", { tableId, fields });
          if (!r.ok) {
            failedRows.push({ title: fields.title || "", error: r.error });
            continue;
          }
          createdRows.push({ id: r.result?.id || null, page: r.result?.page || null, title: fields.title || "" });
        }
        await reload();
        return {
          ok: true,
          id: tableId,
          tableId,
          title: dbTitle,
          path: cr.result.path,
          titleColumnLabel: plan.titleColumnLabel || "Name",
          columns: [{ key: "title", label: plan.titleColumnLabel || "Name", type: "text" }, ...createdColumns],
          rows: createdRows,
          ...(warnings.length ? { warnings } : {}),
          ...(failedColumns.length ? { failed_columns: failedColumns } : {}),
          ...(failedRows.length ? { failed_rows: failedRows } : {}),
        };
      }
      case "update_workspace": {
        if (typeof a.name === "string" && a.name.trim()) {
          const r = await aiRequest("workspace_set_name", { name: a.name.trim() });
          if (!r.ok) return { ok: false, error: r.error };
        }
        if (a.regional && typeof a.regional === "object") {
          const r = await aiRequest("workspace_set_regional", a.regional);
          if (!r.ok) return { ok: false, error: r.error };
        }
        await refreshWorkspaceMeta();
        await reload();
        return { ok: true };
      }
      case "update_workspace_memory":
      case "update_client_memory": {
        await refreshAiWorkspace();
        const kind = name === "update_client_memory" ? "clientMemory" : "memory";
        const content = String(a.content ?? "");
        if (!content.trim()) return { ok: false, error: "content is required" };
        const current = kind === "clientMemory" ? state.ai.workspace.clientMemory : state.ai.workspace.memory;
        const next = a.mode === "replace" ? content : (current && current.trim() ? `${current.replace(/\s+$/, "")}\n\n${content}` : content);
        let r = null;
        try { r = await api.aiWorkspaceSave?.(kind, { content: next }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
        if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Could not save memory" };
        if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
        render();
        return { ok: true, kind };
      }
      case "save_skill": {
        let r = null;
        try {
          r = await api.aiWorkspaceSave?.("skill", { name: String(a.name || ""), content: String(a.content || ""), previousSlug: String(a.previousSlug || "") });
        } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
        if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Could not save skill" };
        if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
        render();
        return { ok: true, name: a.name };
      }
      case "delete_skill": {
        let r = null;
        try { r = await api.aiWorkspaceDeleteSkill?.(String(a.slug || "")); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
        if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Could not delete skill" };
        if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
        render();
        return { ok: true };
      }
      case "add_column":
        return aiCoreMutate(name, normalizeAddColumnArgs(a));
      case "update_column":
      case "add_column_option":
      case "rename_column_option":
      case "delete_column_option":
      case "set_column_option_color":
      case "add_row":
      case "set_cell":
      case "delete_row":
      case "delete_column":
      case "upsert_view":
      case "set_view":
      case "delete_view":
      case "set_view_options":
      case "rename_element":
      case "move_element":
      case "duplicate_element":
      case "set_favorite":
      case "set_locked":
      case "delete_element":
      case "add_section":
      case "rename_section":
      case "delete_section":
      case "set_element_section":
      case "clean_orphaned_assets":
        return aiCoreMutate(name, a);
      default:
        return { ok: false, error: `Unknown tool: ${name}` };
    }
  }

  function renderAiSettingsCard() {
    const prefs = state.ai.prefs;
    const providers = Array.isArray(prefs.providers) && prefs.providers.length ? prefs.providers : AI_PROVIDER_FALLBACK;
    const enableBox = el("input", { type: "checkbox", checked: prefs.enabled === true });
    const providerSel = el("select", { class: "form-input settings-select" },
      ...providers.map((p: any) => el("option", { value: p.id }, p.label + (p.cli ? (prefs.claudeCliAvailable ? " (detected)" : " (not found)") : ""))),
    );
    providerSel.value = prefs.provider;
    const panelSel = el("select", { class: "form-input settings-select" },
      el("option", { value: "auto" }, "Adapt to window width"),
      el("option", { value: "right" }, "Always on the right"),
      el("option", { value: "bottom" }, "Always bottom sheet"),
    );
    panelSel.value = prefs.panelPosition || "auto";
    const imageSupportSel = el("select", { class: "form-input settings-select ai-image-support-sel" },
      el("option", { value: "auto" }, "Automatic (use the built-in model list)"),
      el("option", { value: "yes" }, "Yes — my model can view images"),
      el("option", { value: "no" }, "No — my model is text-only"),
    );
    imageSupportSel.value = prefs.imageSupport || "auto";
    const modelInput = el("input", { class: "form-input", type: "text", value: prefs.model || "", placeholder: "Default model" });
    const baseUrlInput = el("input", { class: "form-input", type: "text", value: prefs.baseUrl || "", placeholder: "https://api.example.com/v1" });
    const keyInput = el("input", {
      class: "form-input", type: "password", value: "", autocomplete: "off",
      placeholder: prefs.hasApiKey ? "Saved on this computer — leave blank to keep" : "Paste your API key",
    });
    const clearKey = prefs.hasApiKey ? el("input", { type: "checkbox" }) : null;
    const keyRow = el("label", { class: "form-label ai-key-row" },
      "API key",
      el("div", { class: "git-field-row" },
        keyInput,
        clearKey ? el("label", { class: "settings-check ai-clear-key" }, clearKey, el("span", {}, "Remove saved key")) : null,
      ),
      el("span", { class: "form-hint" }, "Stored only on this computer, never in workspace files or Git."),
    );
    const baseRow = el("label", { class: "form-label ai-baseurl-row" },
      "Base URL", baseUrlInput,
      el("span", { class: "form-hint" }, "The OpenAI-compatible endpoint, for example a local Ollama server."),
    );
    const cliHint = el("div", { class: "form-hint ai-cli-hint" },
      prefs.claudeCliAvailable
        ? "Claude CLI was found on this computer. Baseless uses its existing login and disables its built-in tools, so every workspace action still goes through Baseless confirmations."
        : "Claude CLI was not found on PATH. Install Claude Code and sign in, or choose a provider with an API key.",
    );
    const syncFields = () => {
      const cur = providers.find((p: any) => p.id === providerSel.value) || providers[0] || {};
      modelInput.placeholder = cur.defaultModel ? `Default: ${cur.defaultModel}` : "Model (if required by the server)";
      baseRow.style.display = cur.needsBaseUrl ? "" : "none";
      keyRow.style.display = cur.cli ? "none" : "";
      if (clearKey && clearKey.parentElement) clearKey.parentElement.style.display = cur.cli ? "none" : "";
      cliHint.style.display = cur.cli ? "" : "none";
    };
    providerSel.addEventListener("change", syncFields);
    syncFields();
    const statusEl = el("div", { class: "form-hint ai-test-status" });
    const formPatch = () => {
      const patch: any = { enabled: enableBox.checked, provider: providerSel.value, model: modelInput.value.trim(), baseUrl: baseUrlInput.value.trim(), panelPosition: panelSel.value, imageSupport: imageSupportSel.value };
      const key = keyInput.value.trim();
      if (key) patch.apiKey = key;
      if (clearKey && clearKey.checked) patch.clearApiKey = true;
      return patch;
    };
    const saveBtn = el("button", { class: "small-btn primary", type: "button", onclick: async () => {
      saveBtn.disabled = true;
      statusEl.textContent = "Saving…";
      let r = null;
      try { r = await api.setAiPrefs?.(formPatch()); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
      saveBtn.disabled = false;
      if (!r || !r.ok) {
        statusEl.textContent = (r && r.error) || "Could not save AI settings";
        showToast((r && r.error) || "Could not save AI settings");
        return;
      }
      state.ai.prefs = { ...state.ai.prefs, ...(r.prefs || {}) };
      if (!state.ai.prefs.enabled) state.ai.open = false;
      showToast(state.ai.prefs.enabled ? "AI assistant enabled" : "AI assistant disabled");
      render();
    } }, "Save AI settings");
    const testBtn = el("button", { class: "small-btn", type: "button", onclick: async () => {
      testBtn.disabled = true;
      statusEl.textContent = "Testing connection…";
      let r = null;
      try { r = await api.aiTest?.(formPatch()); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
      testBtn.disabled = false;
      statusEl.textContent = r && r.ok ? `Connection OK — ${r.reply || "ready"}` : `Connection failed: ${(r && r.error) || "unknown error"}`;
    } }, "Test connection");
    return [
      el("section", { class: "welcome-card settings-ai-card" },
        el("h2", { class: "welcome-h2" }, "AI assistant"),
        el("p", { class: "welcome-p" }, "Optional and off by default. When enabled, the assistant knows what you are looking at and can read and act across the entire workspace. Destructive actions always stop for your confirmation first. Chats are saved on this computer and never synced to Git; messages are sent to your selected AI provider while you chat."),
        el("label", { class: "settings-check" }, enableBox, el("span", {}, "Enable AI assistant")),
        el("label", { class: "form-label" }, "Provider",
          el("div", { class: "git-field-row" },
            providerSel,
            el("button", {
              class: "small-btn", type: "button",
              onclick: async () => { state.ai.open = false; state.library.tab = "ai"; await openLibrary(); },
            }, "Open Library AI workspace"),
          ),
          el("span", { class: "form-hint" }, "Use Claude CLI if Claude Code is installed and signed in, or choose an API provider."),
        ),
        el("label", { class: "form-label" }, "Assistant panel", panelSel, el("span", { class: "form-hint" }, "Choose where the assistant lives: adaptive, always on the right, or always a bottom sheet.")),
        el("label", { class: "form-label" }, "Model", modelInput,
          el("span", { class: "form-hint" }, "Leave blank to use the provider's default model."),
          prefs.capabilities && prefs.capabilities.summary ? el("span", { class: "form-hint ai-settings-capability" }, prefs.capabilities.summary) : null,
        ),
        el("label", { class: "form-label" }, "Can this model view images?", imageSupportSel,
          el("span", { class: "form-hint" }, "Baseless knows the image support of common models. If your model is not recognised or its support changed, choose Yes or No — with Yes images are sent to it, and if it cannot see them the error tells you and you can switch to No."),
        ),
        baseRow,
        keyRow,
        cliHint,
        el("div", { class: "welcome-actions" }, saveBtn, testBtn),
        statusEl,
        el("div", { class: "form-hint" }, "Workspace instructions, workspace memory and skills live in Library → AI workspace and can be synced with Git. Personal memory about you is stored only on this computer."),
      ),
    ];
  }







  /** Default view when nothing is selected: workspace picker, getting started, shortcuts. */
  return {
    buildButtonAiContext, buildFormulaAiContext, createAiAssistBox, selectionTextFromElement,
    selectedTextOutsideAi, trackAiTextSelection, captureAiSelection, aiContextSnapshot, activeAiChat,
    newAiChatId, ensureActiveAiChat, persistAiChats, deleteAiChat, clearAllAiChats, focusAiComposer,
    openAiChat, toggleAiChat, startNewAiChat, toggleAiPanel, renderAiToggleButton, setAiMode,
    cycleAiMode, aiModeCycleFromKeyboard, renderAiModeControl, renderAiChatHistoryControl,
    renderAiMessage, renderAiConfirmCard, resolveAiConfirmation, requestAiConfirmation, syncAiPanel,
    aiPanelPlacement, aiPanelWidth, syncAiPanelWidth, refreshAiPlacement, persistAiPanelWidth,
    startAiPanelResize, startAiSheetDrag, renderAiPanel, aiProviderMessages, sendAiMessage,
    runAiAgent, aiWebPageWriteAllowed, aiWebDrawingAllowed, aiWebDatabaseWriteAllowed,
    materializeAiPageImages, openArticleClarifyDialog, pullArticlePage, openPullArticleDialog,
    aiRequest, aiCoreMutate, executeAiTool, renderAiSettingsCard,
    clearAiCapturedText: () => { aiCapturedText = ""; },
    getAiPanelEl: () => aiPanelEl,
  };
}
