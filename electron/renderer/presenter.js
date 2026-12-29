// Presenter (second screen) window: live speaker notes, navigation controls
// and a smaller view of the current/next slide. State is pushed from the main
// slide presentation window; controls send commands back to it.
import { normalizePresenterState, presenterCounter, presenterCommandFromKey } from "./presenter-model.js";

const api = window.baselessPresenter;
let current = normalizePresenterState({});
let outlineKey = "";
let startedAt = Date.now();
let clockTimer = null;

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

const root = document.getElementById("presenter-root");
const titleEl = el("h1", { class: "presenter-title" }, "Slides");
const counterEl = el("span", { class: "presenter-counter" }, "Slide 1 of 1");
const clockEl = el("span", { class: "presenter-clock" }, "");
const elapsedEl = el("span", { class: "presenter-elapsed" }, "00:00");
const notesBody = el("div", { class: "presenter-notes-body" });
const notesSlideEl = el("span", { class: "presenter-notes-slide" }, "");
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

jumpSelect.addEventListener("change", () => {
  const idx = Number(jumpSelect.value);
  if (Number.isFinite(idx)) send("goto", { index: idx });
});

function send(type, extra = {}) {
  try { Promise.resolve(api?.command({ type, ...extra })).catch(() => {}); } catch { /* ignore */ }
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
  current = state;
  for (const [key, value] of Object.entries(state.themeVars || {})) {
    document.documentElement.style.setProperty(key, value);
  }
  titleEl.textContent = state.pageTitle;
  document.title = `Presenter — ${state.pageTitle}`;
  counterEl.textContent = presenterCounter(state);
  notesSlideEl.textContent = `Slide ${state.index + 1}`;
  notesBody.replaceChildren();
  if (state.notes && state.notes.trim()) {
    notesBody.classList.remove("is-empty");
    notesBody.textContent = state.notes;
  } else {
    notesBody.classList.add("is-empty");
    notesBody.textContent = "No speaker notes for this slide. Add speaker notes below the slide in the editor.";
  }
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

root.append(
  el("div", { class: "presenter-app" },
    el("header", { class: "presenter-topbar" },
      el("div", { class: "presenter-title-wrap" },
        el("span", { class: "presenter-badge" }, "Presenter"),
        titleEl,
      ),
      el("div", { class: "presenter-meta" },
        counterEl,
        el("span", { class: "presenter-clock-wrap" }, el("span", { class: "presenter-meta-label" }, "Time "), clockEl),
        el("span", { class: "presenter-clock-wrap" }, el("span", { class: "presenter-meta-label" }, "Elapsed "), elapsedEl),
      ),
    ),
    el("main", { class: "presenter-main" },
      el("section", { class: "presenter-notes-panel" },
        el("div", { class: "presenter-panel-head" },
          el("span", { class: "presenter-panel-title" }, "Speaker notes"),
          notesSlideEl,
        ),
        notesBody,
      ),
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
  ),
);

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
window.addEventListener("pagehide", () => { if (clockTimer) clearInterval(clockTimer); });
