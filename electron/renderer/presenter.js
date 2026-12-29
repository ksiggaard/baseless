// Presenter (second screen) window: live speaker notes, navigation controls
// and a smaller view of the current/next slide. State is pushed from the main
// slide presentation window; controls send commands back to it.
import {
  normalizePresenterState, presenterCounter, presenterCommandFromKey,
  PRESENTER_LAYOUTS, normalizePresenterLayout, applyNotesFormat,
} from "./presenter-model.js";
import { renderSpeakerNotes } from "./notes-markdown.js";

const api = window.baselessPresenter;
let current = normalizePresenterState({});
let outlineKey = "";
let startedAt = Date.now();
let clockTimer = null;
let layout = "slides";
let notesEditing = false;
let editingSlideIndex = -1;
let notesSaveTimer = 0;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (v === null || v === undefined || v === false) continue;
    else if (v === true) node.setAttribute(k, "");
    else node.setAttribute(k, String(v));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function loadLayout() {
  try { return normalizePresenterLayout(localStorage.getItem("baseless.presenterLayout")); } catch { return "slides"; }
}

const root = document.getElementById("presenter-root");
const titleEl = el("h1", { class: "presenter-title" }, "Slides");
const counterEl = el("span", { class: "presenter-counter" }, "Slide 1 of 1");
const clockEl = el("span", { class: "presenter-clock" }, "");
const elapsedEl = el("span", { class: "presenter-elapsed" }, "00:00");
const notesPanel = el("section", { class: "presenter-notes-panel" });
const notesModeEl = el("span", { class: "presenter-notes-mode" }, "Read-only");
const notesBody = el("div", { class: "presenter-notes-body" });
const notesSlideEl = el("span", { class: "presenter-notes-slide" }, "");
const notesEditor = el("textarea", {
  class: "presenter-notes-input", rows: "10", spellcheck: "true",
  placeholder: "Write speaker notes… Markdown: **bold**, *italic*, - bullets",
  "aria-label": "Speaker notes editor",
});
const notesEditorWrap = el("div", { class: "presenter-notes-editor" });
const notesEditBtn = el("button", {
  class: "presenter-btn presenter-notes-edit", type: "button",
  title: "Unlock speaker notes for editing",
  "aria-label": "Edit speaker notes",
  onclick: () => setNotesMode(!notesEditing),
}, "Edit notes");
const currentHost = el("div", { class: "presenter-slide-host presenter-current-slide" });
const nextHost = el("div", { class: "presenter-slide-host presenter-next-slide" });
const currentCaption = el("span", { class: "presenter-preview-caption" }, "");
const nextCaption = el("span", { class: "presenter-preview-caption" }, "");
const jumpSelect = el("select", { class: "presenter-jump", "aria-label": "Jump to slide" });
const stepInfo = el("span", { class: "presenter-step-info" }, "");
const prevBtn = el("button", { class: "presenter-btn presenter-prev", type: "button", title: "Previous (←)", onclick: () => send("prev") }, "← Previous");
const nextBtn = el("button", { class: "presenter-btn presenter-next", type: "button", title: "Next (→)", onclick: () => send("next") }, "Next →");
const firstBtn = el("button", { class: "presenter-btn", type: "button", title: "First slide (Home)", onclick: () => send("first") }, "Start");
const lastBtn = el("button", { class: "presenter-btn", type: "button", title: "Last slide (End)", onclick: () => send("last") }, "End");
const exitBtn = el("button", { class: "presenter-btn presenter-exit", type: "button", title: "Exit presentation (Esc)", onclick: () => send("close") }, "Exit presentation");

const layoutButtons = PRESENTER_LAYOUTS.map((info) => el("button", {
  class: "presenter-layout-btn", type: "button",
  title: `${info.label} — ${info.hint}`,
  "aria-label": `Presenter layout: ${info.label}`,
  "aria-pressed": "false",
  "data-layout": info.id,
  onclick: () => setLayout(info.id),
}, info.label));
const layoutPicker = el("div", { class: "presenter-layout-picker", role: "group", "aria-label": "Presenter layout" }, ...layoutButtons);

const noteTool = (label, action, title, extra = "") => el("button", {
  class: `presenter-note-tool${extra ? ` ${extra}` : ""}`, type: "button", title,
  "aria-label": title,
  onmousedown: (e) => e.preventDefault(),
  onclick: () => formatNotes(action),
}, label);
const notesToolbar = el("div", { class: "presenter-notes-toolbar", role: "toolbar", "aria-label": "Format speaker notes" },
  noteTool("B", "bold", "Bold (Ctrl/Cmd+B)", "is-bold"),
  noteTool("I", "italic", "Italic (Ctrl/Cmd+I)", "is-italic"),
  noteTool("Code", "code", "Inline code"),
  noteTool("• List", "bullet", "Bullet list"),
  noteTool("1. List", "numbered", "Numbered list"),
  noteTool("H", "heading", "Heading"),
);
notesEditorWrap.append(notesToolbar, notesEditor);

jumpSelect.addEventListener("change", () => {
  const idx = Number(jumpSelect.value);
  if (Number.isFinite(idx)) send("goto", { index: idx });
});

function send(type, extra = {}) {
  if (type !== "notes" && notesEditing) flushNotes();
  try { Promise.resolve(api?.command({ type, ...extra })).catch(() => {}); } catch { /* ignore */ }
}

function sendNotesNow() {
  if (!notesEditing) return;
  const slideIndex = editingSlideIndex >= 0 ? editingSlideIndex : current.index;
  send("notes", { index: slideIndex, pageId: current.pageId, notes: notesEditor.value });
}

function flushNotes() {
  if (notesSaveTimer) { clearTimeout(notesSaveTimer); notesSaveTimer = 0; }
  if (!notesEditing) return;
  current = { ...current, notes: notesEditor.value };
  sendNotesNow();
}

function scheduleNotesSave() {
  if (notesSaveTimer) clearTimeout(notesSaveTimer);
  notesSaveTimer = setTimeout(() => {
    notesSaveTimer = 0;
    if (notesEditing) sendNotesNow();
  }, 220);
}

function renderNotesView(notes) {
  const text = String(notes || "");
  const hasContent = !!text.trim();
  notesBody.classList.toggle("is-empty", !hasContent);
  notesBody.classList.toggle("presenter-notes-rich", hasContent);
  if (hasContent) notesBody.innerHTML = renderSpeakerNotes(text);
  else notesBody.textContent = "No speaker notes for this slide. Add speaker notes below the slide in the editor or unlock editing with Edit notes.";
}

function updateNotesModeUi() {
  notesPanel.classList.toggle("is-editing", notesEditing);
  notesModeEl.textContent = notesEditing ? "Editing speaker notes" : "Read-only";
  notesModeEl.classList.toggle("is-editing", notesEditing);
  notesBody.hidden = notesEditing;
  notesEditorWrap.hidden = !notesEditing;
  notesEditBtn.textContent = notesEditing ? "Done" : "Edit notes";
  notesEditBtn.classList.toggle("active", notesEditing);
  notesEditBtn.setAttribute("aria-pressed", notesEditing ? "true" : "false");
  notesEditBtn.setAttribute("aria-label", notesEditing ? "Finish editing speaker notes" : "Edit speaker notes");
  notesEditBtn.disabled = !current.notesEditable;
  notesEditBtn.title = !current.notesEditable
    ? "This page is read-only"
    : notesEditing ? "Lock speaker notes (read-only)" : "Unlock speaker notes for editing";
}

function setNotesMode(editing) {
  const next = !!editing && current.notesEditable;
  if (next === notesEditing) return;
  if (!next) flushNotes();
  notesEditing = next;
  editingSlideIndex = notesEditing ? current.index : -1;
  if (notesEditing) notesEditor.value = current.notes || "";
  else renderNotesView(current.notes || "");
  updateNotesModeUi();
  if (notesEditing) {
    requestAnimationFrame(() => {
      notesEditor.focus();
      const end = notesEditor.value.length;
      try { notesEditor.setSelectionRange(end, end); } catch { /* ignore */ }
    });
  }
}

function formatNotes(action) {
  if (!notesEditing) return;
  const result = applyNotesFormat(notesEditor.value, notesEditor.selectionStart, notesEditor.selectionEnd, action);
  notesEditor.value = result.text;
  current = { ...current, notes: result.text };
  notesEditor.focus();
  try { notesEditor.setSelectionRange(result.selectionStart, result.selectionEnd); } catch { /* ignore */ }
  scheduleNotesSave();
}

notesEditor.addEventListener("input", () => {
  current = { ...current, notes: notesEditor.value };
  scheduleNotesSave();
});
notesEditor.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setNotesMode(false); return; }
  if ((e.metaKey || e.ctrlKey) && !e.altKey) {
    const k = String(e.key || "").toLowerCase();
    if (k === "b") { e.preventDefault(); formatNotes("bold"); }
    else if (k === "i") { e.preventDefault(); formatNotes("italic"); }
  }
});

function setLayout(next) {
  layout = normalizePresenterLayout(next);
  const app = document.querySelector(".presenter-app");
  if (app) {
    for (const info of PRESENTER_LAYOUTS) app.classList.remove(`presenter-layout-${info.id}`);
    app.classList.add(`presenter-layout-${layout}`);
  }
  for (const btn of layoutButtons) {
    const active = btn.dataset.layout === layout;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  }
  try { localStorage.setItem("baseless.presenterLayout", layout); } catch { /* ignore */ }
}

function fmtElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}

function tickClock() {
  const now = new Date();
  clockEl.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  elapsedEl.textContent = fmtElapsed(Date.now() - startedAt);
}

function drawOutline(state) {
  const key = `${state.pageId}|${state.slideCount}|${state.outline.map((o) => `${o.index}:${o.title}`).join("|")}`;
  if (key === outlineKey) return;
  outlineKey = key;
  jumpSelect.replaceChildren(...state.outline.map((o) => el("option", { value: String(o.index) }, `${o.index + 1}. ${o.title}`)));
}

function renderState(raw) {
  const state = normalizePresenterState(raw);
  const prevIndex = current.index;
  const slideChanged = prevIndex !== state.index;
  if (notesEditing && !slideChanged) {
    // Keep the presenter's in-progress draft while the main window mirrors it.
    state.notes = notesEditor.value;
    current = state;
  } else if (notesEditing && slideChanged) {
    current = state;
    editingSlideIndex = state.index;
    notesEditor.value = state.notes;
  } else {
    current = state;
  }
  if (!state.notesEditable && notesEditing) setNotesMode(false);
  for (const [key, value] of Object.entries(state.themeVars || {})) {
    document.documentElement.style.setProperty(key, value);
  }
  titleEl.textContent = state.pageTitle;
  document.title = `Presenter — ${state.pageTitle}`;
  counterEl.textContent = presenterCounter(state);
  notesSlideEl.textContent = `Slide ${state.index + 1}`;
  if (!notesEditing) renderNotesView(state.notes);
  else if (slideChanged) notesEditor.value = state.notes;
  updateNotesModeUi();
  currentHost.innerHTML = state.slideHtml || "";
  nextHost.innerHTML = state.nextHtml || "";
  currentCaption.textContent = `Current · ${state.index + 1} / ${state.slideCount}`;
  nextCaption.textContent = state.nextHtml && state.nextIndex != null
    ? `Next · ${state.nextIndex + 1}${state.nextTitle ? ` · ${state.nextTitle}` : ""}`
    : "End of presentation";
  if (!state.nextHtml) nextHost.append(el("div", { class: "presenter-next-empty" }, "End of presentation"));
  stepInfo.textContent = state.stepCount > 1 ? `Step ${state.stepIndex + 1} / ${state.stepCount}` : "";
  drawOutline(state);
  if (outlineKey && jumpSelect.options.length) jumpSelect.value = String(state.index);
  firstBtn.disabled = state.index === 0 && state.stepIndex === 0;
  prevBtn.disabled = state.index === 0 && state.stepIndex === 0;
  nextBtn.disabled = state.index >= state.slideCount - 1 && state.stepIndex >= state.stepCount - 1;
  lastBtn.disabled = state.index >= state.slideCount - 1 && state.stepIndex >= state.stepCount - 1;
}

notesPanel.append(
  el("div", { class: "presenter-panel-head" },
    el("div", { class: "presenter-panel-title-wrap" },
      el("span", { class: "presenter-panel-title" }, "Speaker notes"),
      notesModeEl,
      notesSlideEl,
    ),
    notesEditBtn,
  ),
  notesBody,
  notesEditorWrap,
);

const appEl = el("div", { class: "presenter-app" },
  el("header", { class: "presenter-topbar" },
    el("div", { class: "presenter-title-wrap" },
      el("span", { class: "presenter-badge" }, "Presenter"),
      titleEl,
    ),
    layoutPicker,
    el("div", { class: "presenter-meta" },
      counterEl,
      el("span", { class: "presenter-clock-wrap" }, el("span", { class: "presenter-meta-label" }, "Time "), clockEl),
      el("span", { class: "presenter-clock-wrap" }, el("span", { class: "presenter-meta-label" }, "Elapsed "), elapsedEl),
    ),
  ),
  el("main", { class: "presenter-main" },
    notesPanel,
    el("aside", { class: "presenter-side" },
      el("section", { class: "presenter-preview-panel" },
        el("div", { class: "presenter-panel-head" },
          el("span", { class: "presenter-panel-title" }, "Current slide"),
          currentCaption,
        ),
        currentHost,
      ),
      el("section", { class: "presenter-preview-panel presenter-next-panel" },
        el("div", { class: "presenter-panel-head" },
          el("span", { class: "presenter-panel-title" }, "Next slide"),
          nextCaption,
        ),
        nextHost,
      ),
    ),
  ),
  el("footer", { class: "presenter-controls" },
    firstBtn,
    prevBtn,
    el("div", { class: "presenter-step-wrap" }, stepInfo),
    nextBtn,
    lastBtn,
    el("label", { class: "presenter-jump-wrap" }, el("span", { class: "presenter-meta-label" }, "Go to"), jumpSelect),
    el("span", { class: "presenter-controls-spacer" }),
    exitBtn,
  ),
);
root.append(appEl);
layout = loadLayout();
setLayout(layout);
renderNotesView("");
updateNotesModeUi();

document.addEventListener("keydown", (e) => {
  const tag = e.target && e.target.tagName ? e.target.tagName : "";
  if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
  const cmd = presenterCommandFromKey(e.key);
  if (!cmd) return;
  e.preventDefault();
  e.stopPropagation();
  if (cmd === "close") send("close");
  else send(cmd);
});

api?.onState?.((raw) => renderState(raw));
try {
  Promise.resolve(api?.ready?.()).catch(() => {});
} catch { /* ignore */ }
tickClock();
clockTimer = setInterval(tickClock, 1000);
window.addEventListener("pagehide", () => {
  if (clockTimer) clearInterval(clockTimer);
  if (notesSaveTimer) clearTimeout(notesSaveTimer);
});
