// Timeline database layout: Gantt-style bars, zoom, grouping, tooltips and
// the per-view / database options dialog.
import { rowValue } from "../row-value.js";
import { propTypeForColumn, optionColorMap, columnIcon } from "../properties-model.js";
import { formatDateRegional } from "../number-format.js";
import { rollupConfig, formatRollupValue } from "../rollup-model.js";
import { calendarDateFields, todayIso } from "../calendar-model.js";
import { isTitleColumnDef } from "../filter-model.js";
import { TIMELINE_ZOOMS, TIMELINE_DEFAULT_ZOOM, normalizeTimelineConfig, resolveTimelineBindings, buildTimelineItems, timelineRange, timelineAxis, timelineBarGeometry, timelineTodayX, buildTimelineLanes, formatTimelineSpan } from "../timeline-model.js";
import type { ElBuilder } from "./types.js";

interface TimelineState {
  timelineZoom?: Record<string, string>;
  meta: { regional?: any };
}

export interface TimelineContext {
  el: ElBuilder;
  state: TimelineState;
  showToast: (message: string) => void;
  rerenderMain: () => void;
  currentReadonly: () => boolean;
  tableViewState: (tableId: string) => any;
  dbRequest: (cmd: string, args?: Record<string, unknown>) => Promise<any>;
  reloadTable: (id: string) => Promise<any>;
  setTableViewOptions: (kind: string, id: string, patch: Record<string, unknown>) => Promise<any>;
  openDatabaseRow: (page: string, data?: any) => void;
  propertyPill: (label: string, color?: any) => any;
  numberDisplayNode: (value: any, format: any) => any;
  rollupNumericDisplayNode: (val: any, def: any) => any;
  formulaValueNode: (val: any, def: any) => any;
  buttonConfigFromDef: (def: any) => any;
  moveAcrossDivider: (order: string[], from: number, target: number, visibleCount: number, lockedAt?: (index: number) => boolean) => any;
  dividerRowEl: (...args: any[]) => any;
}

export function createTimelineFeature(ctx: TimelineContext) {
  const {
    el, state, showToast, rerenderMain, currentReadonly, tableViewState, dbRequest, reloadTable,
    setTableViewOptions, openDatabaseRow, propertyPill, numberDisplayNode, rollupNumericDisplayNode,
    formulaValueNode, buttonConfigFromDef, moveAcrossDivider, dividerRowEl,
  } = ctx;
  /** Compact display node for a timeline property value/tooltip row. */
  function timelineValueNode(row: any, def: any): any {
    if (!def || !row) return el("span", { class: "timeline-prop-empty" }, "—");
    const val = rowValue(row, def);
    const ptype = propTypeForColumn(def);
    if (val == null || val === "" || (Array.isArray(val) && val.length === 0)) return el("span", { class: "timeline-prop-empty" }, "—");
    if (ptype === "checkbox") return el("span", {}, val === true ? "✓" : "—");
    const cfgOptions = def.config && Array.isArray(def.config.options) ? def.config.options : [];
    const colorMap = optionColorMap(cfgOptions);
    if (Array.isArray(val)) {
      return el("span", { class: "timeline-prop-list" },
        ...val.slice(0, 4).map((x) => (ptype === "multi_select" || ptype === "select"
          ? propertyPill(String(x), colorMap[String(x)])
          : el("span", { class: "chip" }, String(x)))),
        val.length > 4 ? el("span", { class: "timeline-prop-more" }, `+${val.length - 4}`) : null,
      );
    }
    if (ptype === "select") return el("span", {}, propertyPill(String(val), colorMap[String(val)]));
    if (ptype === "number") return el("span", {}, numberDisplayNode(val, def.config && def.config.number));
    if (ptype === "date" || ptype === "created_time" || ptype === "last_edited_time") {
      return el("span", {}, formatDateRegional(val, state.meta.regional));
    }
    if (ptype === "rollup") {
      const rc = rollupConfig(def);
      const numNode = rollupNumericDisplayNode(val, def);
      return el("span", {}, numNode || (rc ? formatRollupValue(val, rc).text : String(val)));
    }
    if (ptype === "formula") return el("span", { class: "formula-text" }, formulaValueNode(val, def));
    if (ptype === "button") return el("span", { class: "button-label-chip" }, buttonConfigFromDef(def).label);
    return el("span", {}, typeof val === "object" ? JSON.stringify(val) : String(val));
  }

  let timelineTooltipEl: any = null;

  function timelineScopeKey(tableId: string, data: any): string {
    const st = tableViewState(tableId);
    return `${tableId}:${st.activeViewId || "all"}`;
  }

  async function saveTimelineConfig(tableId: string, data: any, timeline: any, layout: any = null): Promise<boolean> {
    const st = tableViewState(tableId);
    const active = st.activeViewId ? (data.views || []).find((v: any) => v.id === st.activeViewId) : null;
    if (active) {
      const payload: Record<string, any> = { id: active.id, name: active.name, timeline };
      if (layout) payload.layout = layout;
      const res = await dbRequest("upsert_view", payload);
      if (!res) return false;
      await reloadTable(tableId);
      return true;
    }
    const r = await setTableViewOptions("database", tableId, { ...(layout ? { layout } : {}), timeline });
    if (!r.ok) { showToast(`Timeline setting failed: ${r.error}`); return false; }
    await reloadTable(tableId);
    return true;
  }

  function ensureTimelineTooltip(): any {
    if (timelineTooltipEl && timelineTooltipEl.isConnected) return timelineTooltipEl;
    timelineTooltipEl = el("div", { class: "timeline-tooltip", role: "tooltip", hidden: "" });
    document.body.append(timelineTooltipEl);
    return timelineTooltipEl;
  }

  function hideTimelineTooltip() {
    if (!timelineTooltipEl) return;
    timelineTooltipEl.remove();
    timelineTooltipEl = null;
  }

  function timelineBarColor(item: any): string {
    return item && item.color ? `var(--opt-${item.color})` : "var(--accent)";
  }

  function showTimelineTooltip(item: any, built: any, clientX: number, clientY: number): void {
    const node = ensureTimelineTooltip();
    const head = el("div", { class: "timeline-tooltip-head" },
      el("span", { class: "timeline-tooltip-swatch", style: `background:${timelineBarColor(item)}` }),
      el("div", { class: "timeline-tooltip-heading" },
        el("div", { class: "timeline-tooltip-title" }, item.title),
        el("div", { class: "timeline-tooltip-span" }, formatTimelineSpan(item)),
      ),
    );
    const showNames = built.config.show_property_names !== false;
    const rows = (built.propertyDefs || []).map((def: any) => el("div", { class: "timeline-tooltip-row" },
      showNames ? el("span", { class: "timeline-tooltip-key" }, def.label || def.key) : null,
      el("span", { class: "timeline-tooltip-val" }, timelineValueNode(item.row, def)),
    ));
    const notes = [];
    if (item.isMilestone && built.endDef) notes.push("No end date — showing as a milestone");
    if (item.openEnded) notes.push("Ongoing — no end date set");
    const rowsNode = rows.length ? el("div", { class: "timeline-tooltip-rows" }, ...rows) : null;
    const notesNode = notes.length ? el("div", { class: "timeline-tooltip-note" }, notes.join(" · ")) : null;
    node.replaceChildren(...[head, rowsNode, notesNode].filter(Boolean));
    node.hidden = false;
    const rect = node.getBoundingClientRect();
    const pad = 8;
    let left = clientX + 16;
    if (left + rect.width > window.innerWidth - pad) left = clientX - rect.width - 16;
    let top = clientY - rect.height - 14;
    if (top < pad) top = clientY + 18;
    if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - rect.height - pad);
    node.style.left = `${Math.round(Math.max(pad, left))}px`;
    node.style.top = `${Math.round(Math.max(pad, top))}px`;
  }

  function timelineBindTooltip(node: any, item: any, built: any): void {
    node.addEventListener("pointermove", (e: any) => { showTimelineTooltip(item, built, e.clientX, e.clientY); });
    node.addEventListener("pointerenter", (e: any) => { showTimelineTooltip(item, built, e.clientX, e.clientY); });
    node.addEventListener("pointerleave", hideTimelineTooltip);
    node.addEventListener("focus", () => {
      const r = node.getBoundingClientRect();
      showTimelineTooltip(item, built, r.left + r.width / 2, r.top + r.height / 2);
    });
    node.addEventListener("blur", hideTimelineTooltip);
  }

  /** Timeline options dialog (per view, or the database for All pages). */
  function openTimelineOptionsDialog(tableId: string, data: any): void {
    document.querySelectorAll(".timeline-options-overlay").forEach((n) => n.remove());
    const ro = currentReadonly();
    const locked = !!data.locked || ro;
    const defs: any[] = Array.isArray(data?.column_defs) ? data.column_defs : [];
    const dateDefs = calendarDateFields(defs);
    const selectDefs = defs.filter((d: any) => d && ["select", "multi_select"].includes(propTypeForColumn(d)));
    const st = tableViewState(tableId);
    const active = st.activeViewId ? (data.views || []).find((v: any) => v.id === st.activeViewId) : null;
    const cur = normalizeTimelineConfig(active ? active.timeline : data.timeline);
    const scope = timelineScopeKey(tableId, data);

    const selectWithMissing = (label: string, options: any[], value: any, placeholder: string | null = null): any => {
      const list: any[] = options.slice();
      if (value && !list.some((o: any) => String(o.value) === String(value))) {
        list.push({ value, label: `Missing (${value})` });
      }
      const sel = el("select", { class: "form-input" },
        ...(placeholder != null ? [el("option", { value: "" }, placeholder)] : []),
        ...list.map((o: any) => el("option", { value: String(o.value), selected: String(o.value) === String(value) ? "selected" : null }, o.label)),
      );
      sel.value = String(value ?? "");
      const field = el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, label), sel);
      field.__select = sel;
      return field;
    };
    const dateOpts = (current: any) => dateDefs.map((d: any) => ({ value: d.key, label: d.label || d.key })).concat(
      current && !dateDefs.some((d: any) => d.key === current) ? [] : [],
    );
    const startSel = selectWithMissing("Start date property", dateOpts(cur.start), cur.start, "Auto (first date property)");
    const endSel = selectWithMissing("End date property", [], cur.end, "None");
    const drawEndOptions = (selected: any) => {
      const opts: any[] = dateDefs.filter((d: any) => d.key !== startSel.__select.value).map((d: any) => ({ value: d.key, label: d.label || d.key }));
      if (selected && !opts.some((o: any) => o.value === selected) && selected !== startSel.__select.value) {
        opts.push({ value: selected, label: `Missing (${selected})` });
      }
      endSel.__select.replaceChildren(
        el("option", { value: "" }, "None"),
        ...opts.map((o: any) => el("option", { value: String(o.value) }, o.label)),
      );
      endSel.__select.value = selected && selected !== startSel.__select.value ? String(selected) : "";
    };
    drawEndOptions(cur.end);
    startSel.__select.addEventListener("change", () => drawEndOptions(endSel.__select.value));
    const zoomSel = selectWithMissing("Zoom", TIMELINE_ZOOMS.map((z) => ({ value: z.id, label: z.label })), cur.zoom);
    const colorSel = selectWithMissing("Colour by", selectDefs.map((d: any) => ({ value: d.key, label: d.label || d.key })), cur.color_by, "None (theme accent)");
    const showNamesBox = el("input", { type: "checkbox", checked: cur.show_property_names !== false ? "checked" : null });

    const propChoices = () => defs.filter((d: any) => d && !isTitleColumnDef(d));
    const chosen: string[] = [];
    for (const key of cur.properties) {
      if (propChoices().some((d: any) => d.key === key) && !chosen.includes(key)) chosen.push(key);
    }
    let propKeys: string[] = [...chosen, ...propChoices().map((d: any) => d.key).filter((k: string) => !chosen.includes(k))];
    let propVisibleCount = chosen.length;
    const propsHost = el("div", { class: "board-options-props timeline-options-props columns-menu-list" });
    let dragProps: any = null;
    const clearPropsDrop = () => propsHost.querySelectorAll(".drag-over-top, .drag-over-bottom, .divider-drag-over").forEach((n: any) => n.classList.remove("drag-over-top", "drag-over-bottom", "divider-drag-over"));
    const dropPropsRow = (e: any, idx: number) => {
      e.preventDefault(); clearPropsDrop();
      if (!dragProps || dragProps.kind !== "item") return;
      const from = dragProps.from; dragProps = null;
      if (from === idx) return;
      const r = e.currentTarget.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      const target = idx - (from < idx ? 1 : 0) + (after ? 1 : 0);
      const moved = moveAcrossDivider(propKeys, from, target, propVisibleCount);
      propKeys = moved.order; propVisibleCount = moved.visibleCount;
      drawProps();
    };
    const dropOnPropsDivider = (e: any) => {
      e.preventDefault(); clearPropsDrop();
      if (!dragProps) return;
      if (dragProps.kind === "divider") {
        const r = e.currentTarget.getBoundingClientRect();
        const after = e.clientY > r.top + r.height / 2;
        dragProps = null;
        propVisibleCount = Math.max(0, Math.min(propKeys.length, propVisibleCount + (after ? 1 : -1)));
        drawProps();
        return;
      }
      const from = dragProps.from;
      dragProps = null;
      const wasVisible = from < propVisibleCount;
      const order = propKeys.slice();
      const moved = order.splice(from, 1)[0] || "";
      let nextVc = propVisibleCount;
      if (wasVisible) { nextVc = Math.max(0, propVisibleCount - 1); order.splice(nextVc, 0, moved); }
      else { order.splice(propVisibleCount, 0, moved); nextVc = Math.min(order.length, propVisibleCount + 1); }
      propKeys = order; propVisibleCount = nextVc;
      drawProps();
    };
    const propsDivider = (visibleCount: number, total: number) => dividerRowEl(visibleCount, total, "board-options-divider props-divider", false,
      (e: any) => { dragProps = { kind: "divider" }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "divider"); },
      dropOnPropsDivider,
      () => { dragProps = null; clearPropsDrop(); });
    const drawProps = () => {
      const rows = [];
      const choicesNow = propChoices();
      propKeys.forEach((key: string, idx: number) => {
        if (idx === propVisibleCount) rows.push(propsDivider(propVisibleCount, propKeys.length));
        const d = choicesNow.find((x: any) => x.key === key);
        if (!d) return;
        rows.push(el("div", {
          class: `columns-menu-item menu-row board-options-row ${idx < propVisibleCount ? "visible" : "hidden"} board-options-prop-row`,
          draggable: "true",
          ondragstart: (e: any) => { dragProps = { kind: "item", from: idx }; e.currentTarget.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", key); },
          ondragend: (e: any) => { e.currentTarget.classList.remove("dragging"); dragProps = null; clearPropsDrop(); },
          ondragover: (e: any) => { if (!dragProps || dragProps.kind !== "item" || dragProps.from === idx) return; e.preventDefault(); clearPropsDrop(); const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.classList.add(e.clientY > r.top + r.height / 2 ? "drag-over-bottom" : "drag-over-top"); },
          ondragleave: (e: any) => e.currentTarget.classList.remove("drag-over-top", "drag-over-bottom"),
          ondrop: (e: any) => dropPropsRow(e, idx),
        },
          el("span", { class: "columns-menu-handle mi", title: "Drag to reorder / show / hide" }, "drag_indicator"),
          el("span", { class: "prop-menu-icon mi" }, columnIcon(d)),
          el("span", { class: "prop-menu-label" }, d.label || d.key),
        ));
      });
      if (propVisibleCount >= propKeys.length) rows.push(propsDivider(propVisibleCount, propKeys.length));
      if (!propKeys.length) rows.push(el("div", { class: "filter-empty-hint" }, "No properties to show"));
      propsHost.replaceChildren(...rows);
    };
    drawProps();

    const overlay = el("div", { class: "confirm-overlay timeline-options-overlay" });
    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
    const save = async () => {
      if (locked) return;
      const timeline = normalizeTimelineConfig({
        ...cur,
        start: startSel.__select.value.trim(),
        end: endSel.__select.value.trim(),
        zoom: zoomSel.__select.value,
        color_by: colorSel.__select.value.trim(),
        properties: propKeys.slice(0, propVisibleCount),
        show_property_names: showNamesBox.checked,
      });
      close();
      if (await saveTimelineConfig(tableId, data, timeline)) {
        delete state.timelineZoom?.[scope];
        rerenderMain();
      }
    };
    if (locked) {
      for (const s of [startSel.__select, endSel.__select, zoomSel.__select, colorSel.__select, showNamesBox]) s.disabled = true;
    }

    overlay.append(el("div", { class: "confirm-dialog timeline-options-dialog", role: "dialog", "aria-label": "Timeline options" },
      el("h3", {}, "Timeline options"),
      el("div", { class: "form-hint" }, "Choose how rows are placed on the time axis. Missing columns are flagged and can be repaired here."),
      el("div", { class: "chart-config-grid" },
        startSel, endSel,
        zoomSel, colorSel,
        el("label", { class: "form-check-row chart-wide" }, showNamesBox, el("span", {}, "Show property names as well as values on rows and tooltips")),
      ),
      el("div", { class: "form-label" }, "Visible properties (above the line: shown · below: hidden)"),
      propsHost,
      el("div", { class: "form-hint" }, locked ? "Locked — timeline settings are read-only" : (active ? "Saved on this view" : "Saved on the database (All pages)")),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary-btn", type: "button", disabled: locked ? "disabled" : null, onclick: () => void save() }, "Save timeline"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    overlay.querySelector(".confirm-dialog")?.addEventListener("mousedown", (e: any) => e.stopPropagation());
    document.body.append(overlay);
  }

  function timelinePropsLine(row: any, built: any): any {
    if (!built.propertyDefs.length) return null;
    const showNames = built.config.show_property_names !== false;
    return el("div", { class: "timeline-row-props" },
      ...built.propertyDefs.map((def: any) => el("span", { class: "timeline-row-prop" },
        showNames ? el("span", { class: "timeline-row-prop-name" }, def.label || def.key) : null,
        el("span", { class: "timeline-row-prop-value" }, timelineValueNode(row, def)),
      )),
    );
  }

  function renderTimeline(tableId: string, data: any, rowsInput: any, opts: any = {}): any {
    const ro = currentReadonly();
    const editable = !ro && !data.locked;
    const defs: any[] = Array.isArray(data?.column_defs) ? data.column_defs : [];
    const config = normalizeTimelineConfig(data.timeline);
    const scope = timelineScopeKey(tableId, data);
    if (!state.timelineZoom || typeof state.timelineZoom !== "object") state.timelineZoom = {};
    const timelineZoom = state.timelineZoom;
    const sessionZoom = timelineZoom[scope];
    const zoomId = TIMELINE_ZOOMS.some((z) => z.id === sessionZoom)
      ? sessionZoom
      : (TIMELINE_ZOOMS.some((z) => z.id === config.zoom) ? config.zoom : TIMELINE_DEFAULT_ZOOM);
    const rows = Array.isArray(rowsInput) ? rowsInput : [];
    const built = buildTimelineItems(rows, defs, config);
    const wrap = el("div", { class: "db-timeline-wrap" });
    const openOptions = () => openTimelineOptionsDialog(tableId, data);
    const openRow = (page: any) => { if (page) openDatabaseRow(page, data); };

    if (!built.startDef) {
      const hasDateFields = Array.isArray(built.dateFields) && built.dateFields.length > 0;
      if (!hasDateFields && !config.start) {
        wrap.append(el("div", { class: "timeline-empty" },
          el("div", { class: "timeline-empty-title" }, "Timeline view needs a date property"),
          el("div", { class: "form-hint" }, "Timeline view needs a date property — add a Date column in table view."),
        ));
      } else {
        const missing = config.start ? `Start property “${config.start}” is missing or not a date.` : "";
        wrap.append(el("div", { class: "timeline-empty" },
          el("div", { class: "timeline-empty-title" }, "Timeline needs a start date"),
          el("div", { class: "form-hint" }, `${missing} Choose a Start date in Timeline options.`),
          editable ? el("button", { class: "small-btn timeline-options-btn timeline-options-open-btn", type: "button", onclick: openOptions }, "Timeline options") : null,
        ));
      }
      return wrap;
    }

    const setZoom = async (nextZoom: string) => {
      if (!TIMELINE_ZOOMS.some((z) => z.id === nextZoom)) return;
      if (!editable) {
        timelineZoom[scope] = nextZoom;
        rerenderMain();
        return;
      }
      delete state.timelineZoom?.[scope];
      if (await saveTimelineConfig(tableId, data, normalizeTimelineConfig({ ...config, zoom: nextZoom }))) rerenderMain();
    };

    const items = built.items;
    const undated = built.undated;
    const warnings = (built.warnings || []).filter((w: any) => w.kind !== "missing-start");
    const warningText = warnings.map((w: any) => {
      if (w.kind === "missing-end") return `End property “${w.key}” is missing — showing range ends or milestones`;
      if (w.kind === "missing-color") return `Colour property “${w.key}” is missing — using the default accent colour`;
      if (w.kind === "missing-property") return `Property “${w.key}” is missing — skipped`;
      return w.key ? `Property “${w.key}” needs attention` : "";
    }).filter(Boolean).join(" · ");
    if (warningText) {
      wrap.append(el("div", { class: "timeline-notice" },
        el("span", { class: "mi timeline-notice-icon", "aria-hidden": "true" }, "info_circle"),
        el("span", { class: "timeline-notice-text" }, warningText),
        editable ? el("button", { class: "small-btn timeline-options-btn", type: "button", onclick: openOptions }, "Timeline options") : null,
      ));
    }

    let scrollEl: any = null;
    let todayX: number | null = null;
    const starts = items.map((it: any) => it.startIso).sort();
    const ends = items.map((it: any) => it.endIso).sort();
    const summary = items.length
      ? `${starts[0]} → ${ends[ends.length - 1]} · ${items.length} dated row${items.length === 1 ? "" : "s"}${undated.length ? ` · ${undated.length} no date` : ""}`
      : "No dated rows";
    const todayBtn = el("button", {
      class: "small-btn timeline-today-btn", type: "button", title: "Scroll today into view",
      onclick: (e: any) => {
        e.preventDefault();
        if (!scrollEl) return;
        if (todayX == null) { showToast("Today is outside this timeline range"); return; }
        scrollEl.scrollTo({ left: Math.max(0, todayX - Math.max(180, scrollEl.clientWidth / 2)), behavior: "smooth" });
      },
    }, "Today");
    const toolbar = el("div", { class: "timeline-toolbar" },
      el("div", { class: "timeline-summary" }, summary),
      el("div", { class: "timeline-tools" },
        el("div", { class: "timeline-zoom", role: "group", "aria-label": "Timeline zoom" },
          ...TIMELINE_ZOOMS.map((z: any) => el("button", {
            class: `small-btn timeline-zoom-btn${z.id === zoomId ? " active" : ""}`, type: "button",
            "aria-pressed": z.id === zoomId ? "true" : "false", title: `${z.label} zoom`,
            onclick: (e: any) => { e.preventDefault(); void setZoom(z.id); },
          }, z.label)),
        ),
        todayBtn,
        editable ? el("button", { class: "small-btn timeline-options-btn", type: "button", onclick: (e: any) => { e.preventDefault(); openOptions(); } }, "Timeline options") : null,
      ),
    );
    wrap.append(toolbar);

    const undatedRowsList = (list: any[]) => {
      if (!list.length) return null;
      const box = el("div", { class: "timeline-undated-list" });
      for (const u of list) {
        const label = el("div", {
          class: "timeline-undated-row", tabindex: "0", role: "button",
          "aria-label": `${u.title}, no date`,
          onclick: (e: any) => { e.preventDefault(); openRow(u.page); },
          onkeydown: (e: any) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openRow(u.page); } },
        },
          el("span", { class: "timeline-row-title" }, u.title),
          built.propertyDefs.length ? timelinePropsLine(u.row, built) : null,
        );
        box.append(label);
      }
      return box;
    };

    if (!items.length) {
      wrap.append(el("div", { class: "timeline-empty" },
        el("div", { class: "timeline-empty-title" }, "No dated rows match this view"),
        el("div", { class: "form-hint" }, undated.length ? `${undated.length} row${undated.length === 1 ? "" : "s"} have no usable start date.` : "Add a start date to a row or adjust the view filter."),
      ));
      const list = undatedRowsList(undated);
      if (list) wrap.append(el("div", { class: "timeline-no-date-lane" }, el("div", { class: "timeline-group-head" }, `No date (${undated.length})`), list));
      return wrap;
    }

    const range = timelineRange(items, zoomId);
    const axis = timelineAxis(range, zoomId);
    todayX = timelineTodayX(todayIso(), axis);
    const lanes = buildTimelineLanes(items, undated, opts.groups || null);
    const timeline = el("div", {
      class: "db-timeline",
      style: `--timeline-width:${axis.widthPx}px;--timeline-label-width:220px`,
      "data-timeline-zoom": zoomId,
    });

    timeline.append(el("div", { class: "timeline-row timeline-axis-row" },
      el("div", { class: "timeline-row-label timeline-axis-corner" }, "Rows"),
      el("div", { class: "timeline-row-track timeline-axis", style: `width:${axis.widthPx}px` },
        todayX != null ? el("div", { class: "timeline-today-line", style: `left:${todayX}px` }) : null,
        ...axis.majors.map((m: any) => el("div", { class: "timeline-major", style: `left:${m.leftPx}px;width:${m.widthPx}px` }, m.label)),
        ...axis.ticks.map((t: any) => el("div", {
          class: `timeline-tick${t.isWeekend ? " is-weekend" : ""}`,
          style: `left:${t.leftPx}px;width:${t.widthPx}px`,
        }, t.label)),
      ),
    ));

    const makeBar = (item: any) => {
      const geo = timelineBarGeometry(item, axis);
      const color = timelineBarColor(item);
      const style = item.isMilestone
        ? `left:${geo.left + geo.width / 2}px;--timeline-bar-color:${color}`
        : `left:${geo.left}px;width:${Math.max(3, geo.width)}px;--timeline-bar-color:${color}`;
      const node = el("button", {
        class: `timeline-bar${item.isMilestone ? " timeline-milestone" : ""}${item.openEnded ? " timeline-open-ended" : ""}`,
        type: "button", style, tabindex: "0",
        "data-row-id": item.rowId, "data-timeline-milestone": item.isMilestone ? "true" : null,
        "aria-label": `${item.title}, ${formatTimelineSpan(item)}`,
        onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); openRow(item.page); },
      },
        !item.isMilestone && geo.width >= 64 ? el("span", { class: "timeline-bar-label" }, item.title) : null,
      );
      timelineBindTooltip(node, item, built);
      return node;
    };
    const makeRowLabel = (item: any) => {
      const node = el("div", {
        class: "timeline-row-label", tabindex: "0", role: "button",
        "aria-label": `${item.title}, ${formatTimelineSpan(item)}`,
        onclick: (e: any) => { e.preventDefault(); openRow(item.page); },
        onkeydown: (e: any) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openRow(item.page); } },
      },
        el("div", { class: "timeline-row-title" }, item.title),
        timelinePropsLine(item.row, built),
      );
      timelineBindTooltip(node, item, built);
      return node;
    };

    for (const lane of lanes.lanes as any[]) {
      if (lane.label) {
        timeline.append(el("div", { class: "timeline-row timeline-group-row" },
          el("div", { class: "timeline-row-label timeline-group-cell" },
            el("div", { class: "timeline-group-head" },
              el("span", { class: "timeline-group-title" }, lane.label),
              el("span", { class: "timeline-group-count" }, String(lane.items.length)),
            ),
          ),
          el("div", { class: "timeline-row-track timeline-group-track", style: `width:${axis.widthPx}px` }),
        ));
      }
      for (const item of lane.items as any[]) {
        const track = el("div", { class: "timeline-row-track", style: `width:${axis.widthPx}px` });
        if (todayX != null) track.append(el("div", { class: "timeline-today-line", style: `left:${todayX}px` }));
        track.append(makeBar(item));
        timeline.append(el("div", { class: "timeline-row", "data-row-id": item.rowId }, makeRowLabel(item), track));
      }
    }

    if (lanes.undated.length) {
      timeline.append(el("div", { class: "timeline-row timeline-no-date-head" },
        el("div", { class: "timeline-row-label timeline-group-cell" },
          el("div", { class: "timeline-group-head" },
            el("span", { class: "timeline-group-title" }, `No date (${lanes.undated.length})`),
          ),
        ),
        el("div", { class: "timeline-row-track timeline-group-track", style: `width:${axis.widthPx}px` }),
      ));
      for (const u of lanes.undated) {
        const label = el("div", {
          class: "timeline-row-label timeline-undated-label", tabindex: "0", role: "button",
          "aria-label": `${u.title}, no date`,
          onclick: (e: any) => { e.preventDefault(); openRow(u.page); },
          onkeydown: (e: any) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openRow(u.page); } },
        },
          el("div", { class: "timeline-row-title" }, u.title),
          timelinePropsLine(u.row, built),
        );
        timeline.append(el("div", { class: "timeline-row timeline-undated" },
          label,
          el("div", { class: "timeline-row-track timeline-undated-track", style: `width:${axis.widthPx}px` },
            el("span", { class: "timeline-undated-note" }, u.reason === "invalid" ? "Invalid date" : "No start date"),
          ),
        ));
      }
    }

    scrollEl = el("div", { class: "timeline-scroll db-timeline-scroll" }, timeline);
    wrap.append(scrollEl);
    return wrap;
  }

  if (typeof window !== "undefined") {
    window.addEventListener("scroll", hideTimelineTooltip, true);
    window.addEventListener("resize", hideTimelineTooltip);
  }
  return { renderTimeline, openTimelineOptionsDialog, saveTimelineConfig, hideTimelineTooltip, timelineValueNode };
}
