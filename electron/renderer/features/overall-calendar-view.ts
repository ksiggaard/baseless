// Top-level calendar combining date/datetime/range fields across all databases.
// Pure model imports; DOM/state/API callbacks are injected from the app shell.
import { buildOverallCalendarEvents, filterOverallCalendarEvents } from "../overall-calendar-model.js";
import {
  todayIso, shiftCalendarMonth, monthGrid, adjacentEventMonth, calendarMonthLabel,
  calendarWeekdayLabels, eventsForDay, agendaDaysForMonth,
} from "../calendar-model.js";
import { normalizeRegional, formatDateRegional } from "../number-format.js";
import { dateConfigForColumn, recurrenceSummary } from "../properties-model.js";
import type { ElBuilder } from "./types.js";

export interface OverallCalendarState {
  overallCalendar?: {
    loading?: boolean;
    sources?: Array<Record<string, any>>;
    fieldHidden?: Map<string, Set<string>>;
    sourcesOpen?: boolean;
  };
  calendarMonth: Record<string, { year: number; month: number }>;
  calendarAgenda?: Record<string, boolean>;
  meta: { regional?: unknown };
}

export interface OverallCalendarViewContext {
  el: ElBuilder;
  state: OverallCalendarState;
  render: () => void;
  openElement: (kind: string, id: string, opts?: Record<string, unknown>) => Promise<unknown>;
  openCalendarGotoDialog: (viewYM: { year: number; month: number }, onPick: (next: { year: number; month: number }) => void) => void;
}

/** Top-level calendar combining date/datetime/range fields across all databases. */
export function renderOverallCalendarView(ctx: OverallCalendarViewContext): any {
  const { el, state, render, openElement, openCalendarGotoDialog } = ctx;
  const oc = state.overallCalendar || { loading: false, sources: [], fieldHidden: new Map(), sourcesOpen: false };
  const header = [
    el("h1", { class: "library-heading" }, "Calendar"),
    el("p", { class: "form-hint overall-calendar-sub" }, "Dates and timespans from every database in this workspace."),
  ];
  if (oc.loading) {
    return el("main", { class: "main" }, el("div", { class: "page-container library-page" }, ...header,
      el("div", { class: "placeholder" }, "Loading calendar…")));
  }
  const sources = Array.isArray(oc.sources) ? oc.sources : [];
  if (!sources.length) {
    return el("main", { class: "main" }, el("div", { class: "page-container library-page" }, ...header,
      el("div", { class: "placeholder" }, "No databases with date properties yet. Add a Date column to a database and its dates will appear here.")));
  }
  const fieldHidden = oc.fieldHidden instanceof Map ? oc.fieldHidden : new Map<string, Set<string>>();
  const allEvents = buildOverallCalendarEvents(sources as any);
  const events = filterOverallCalendarEvents(allEvents, new Set(), fieldHidden);
  let totalFields = 0;
  let visibleFields = 0;
  let activeSources = 0;
  for (const src of sources) {
    const fields = Array.isArray(src.dateFields) ? src.dateFields : [];
    const hiddenForSource = fieldHidden.get(src.id) instanceof Set ? fieldHidden.get(src.id)! : new Set<string>();
    const shown = fields.filter((d: any) => !hiddenForSource.has(d.key)).length;
    totalFields += fields.length;
    visibleFields += shown;
    if (shown > 0) activeSources += 1;
  }
  const setFieldHidden = (sourceId: string, fieldKey: string, hidden: boolean) => {
    const next = new Map(oc.fieldHidden instanceof Map ? oc.fieldHidden : []);
    const set = new Set(next.get(sourceId) instanceof Set ? next.get(sourceId) : []);
    if (hidden) set.add(fieldKey); else set.delete(fieldKey);
    if (set.size) next.set(sourceId, set); else next.delete(sourceId);
    oc.fieldHidden = next;
    oc.sourcesOpen = true;
    render();
  };
  const setSourceHidden = (src: Record<string, any>, hidden: boolean) => {
    const next = new Map(oc.fieldHidden instanceof Map ? oc.fieldHidden : []);
    if (hidden) next.set(src.id, new Set((src.dateFields || []).map((d: any) => d.key)));
    else next.delete(src.id);
    oc.fieldHidden = next;
    oc.sourcesOpen = true;
    render();
  };
  const sourceGroups = sources.map((src: Record<string, any>) => {
    const fields = Array.isArray(src.dateFields) ? src.dateFields : [];
    const hiddenForSource = fieldHidden.get(src.id) instanceof Set ? fieldHidden.get(src.id)! : new Set<string>();
    const shown = fields.filter((d: any) => !hiddenForSource.has(d.key)).length;
    const dbCheck = el("input", {
      type: "checkbox", "aria-label": `Show all dates in ${src.name}`,
      onchange: (e: any) => setSourceHidden(src, !e.target.checked),
    });
    dbCheck.checked = shown === fields.length && fields.length > 0;
    dbCheck.indeterminate = shown > 0 && shown < fields.length;
    return el("div", { class: "overall-calendar-source-group", "data-source-id": src.id },
      el("label", { class: "overall-calendar-source-row" },
        dbCheck,
        el("span", { class: "overall-calendar-source-name" }, src.name),
        el("span", { class: "overall-calendar-source-count" }, `${shown}/${fields.length}`),
      ),
      el("div", { class: "overall-calendar-source-fields" },
        ...fields.map((def: any) => {
          const key = def.key;
          const label = def.label || key;
          const cb = el("input", {
            type: "checkbox", "aria-label": `Show ${label} in ${src.name}`,
            onchange: (e: any) => setFieldHidden(src.id, key, !e.target.checked),
          });
          cb.checked = !hiddenForSource.has(key);
          const dcfg = dateConfigForColumn(def);
          const dateFmt = dcfg.format;
          const fmtLabel = `${dateFmt === "range" ? "range" : dateFmt === "datetime" ? "datetime" : "date"}${dcfg.recurrence ? ` · ${recurrenceSummary(dcfg.recurrence)}` : ""}`;
          return el("label", { class: "overall-calendar-field-row", "data-date-key": key },
            cb,
            el("span", { class: "overall-calendar-field-label" }, label),
            el("span", { class: "overall-calendar-field-type" }, fmtLabel),
          );
        }),
      ),
    );
  });
  const sourcePicker = el("div", { class: "overall-calendar-sources", role: "group", "aria-label": "Calendar events to display" },
    el("button", {
      class: "small-btn overall-calendar-sources-btn", type: "button", "aria-expanded": oc.sourcesOpen ? "true" : "false",
      "aria-haspopup": "dialog",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); oc.sourcesOpen = !oc.sourcesOpen; render(); },
    },
      el("span", { class: "mi", "aria-hidden": "true" }, "filter"),
      "Choose events",
      el("span", { class: "overall-calendar-sources-summary" }, `${activeSources}/${sources.length} databases · ${visibleFields}/${totalFields} date properties`),
      el("span", { class: "mi overall-calendar-sources-chevron", "aria-hidden": "true" }, oc.sourcesOpen ? "chevron_up" : "chevron_down"),
    ),
    oc.sourcesOpen ? el("div", { class: "overall-calendar-source-drawer", role: "dialog", "aria-label": "Choose calendar events" },
      el("div", { class: "overall-calendar-source-head" },
        el("div", {},
          el("div", { class: "overall-calendar-source-title" }, "Databases & Date properties"),
          el("div", { class: "form-hint" }, "Choose databases and the date properties inside each one."),
        ),
        el("div", { class: "overall-calendar-source-actions" },
          el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); oc.fieldHidden = new Map(); oc.sourcesOpen = true; render(); } }, "Select all"),
          el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => {
            e.preventDefault(); e.stopPropagation();
            const next = new Map<string, Set<string>>();
            for (const src of sources) next.set(src.id, new Set((src.dateFields || []).map((d: any) => d.key)));
            oc.fieldHidden = next; oc.sourcesOpen = true; render();
          } }, "Clear all"),
        ),
      ),
      ...sourceGroups,
    ) : null,
  );
  const sourceChips = sourcePicker;
  const today = todayIso();
  const [todayY, todayM] = (today || "2000-01-01").split("-").map(Number);
  const calKey = "overall";
  const savedMonth = state.calendarMonth[calKey];
  const viewYM = savedMonth && Number.isFinite(savedMonth.year) && Number.isFinite(savedMonth.month)
    ? savedMonth
    : { year: todayY || 2000, month: todayM || 1 };
  const goYM = (ym: { year: number; month: number } | null) => {
    if (!ym) return;
    state.calendarMonth[calKey] = ym;
    render();
  };
  const goMonth = (delta: number) => goYM(shiftCalendarMonth(viewYM.year, viewYM.month, delta));
  const goToday = () => goYM({ year: todayY || 2000, month: todayM || 1 });
  const weekStart = normalizeRegional(state.meta.regional).week_start;
  const weeks = monthGrid(viewYM.year, viewYM.month, weekStart);
  const prevEventYM = adjacentEventMonth(events, viewYM.year, viewYM.month, -1);
  const nextEventYM = adjacentEventMonth(events, viewYM.year, viewYM.month, 1);
  const navBtn = (icon: string, title: string, fn: () => void, disabled = false, extraClass = "") => el("button", {
    class: `db-calendar-nav-btn mi${extraClass ? ` ${extraClass}` : ""}`, type: "button", title, "aria-label": title,
    disabled: disabled ? "disabled" : null,
    onmousedown: (e: any) => { e.preventDefault(); if (!disabled) fn(); },
  }, icon);
  const agendaMode = !!(state.calendarAgenda && state.calendarAgenda[calKey]);
  const setAgendaMode = (next: boolean) => {
    if (!state.calendarAgenda) state.calendarAgenda = {};
    state.calendarAgenda[calKey] = next;
    render();
  };
  const head = el("div", { class: "db-calendar-head" },
    el("div", { class: "db-calendar-month" },
      el("span", { class: "mi db-calendar-month-icon", "aria-hidden": "true" }, "calendar_month"),
      el("span", { class: "db-calendar-month-label" }, calendarMonthLabel(viewYM.year, viewYM.month)),
    ),
    el("div", { class: "db-calendar-nav" },
      navBtn("first_page", "Previous month with events", () => goYM(prevEventYM), !prevEventYM, "db-calendar-jump-btn db-calendar-jump-prev"),
      navBtn("chevron_left", "Previous month", () => goMonth(-1)),
      el("button", {
        class: `small-btn db-calendar-agenda-toggle${agendaMode ? " active" : ""}`, type: "button", title: agendaMode ? "Show month grid" : "Show agenda list", "aria-pressed": agendaMode ? "true" : "false",
        onmousedown: (e: any) => { e.preventDefault(); setAgendaMode(!agendaMode); },
      }, agendaMode ? "Month" : "Agenda"),
      el("button", {
        class: "small-btn db-calendar-goto-btn", type: "button", title: "Go to month and year",
        onmousedown: (e: any) => { e.preventDefault(); openCalendarGotoDialog(viewYM, (next) => goYM(next)); },
      }, "Go to…"),
      el("button", { class: "small-btn db-calendar-today-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); goToday(); } }, "Today"),
      navBtn("chevron_right", "Next month", () => goMonth(1)),
      navBtn("last_page", "Next month with events", () => goYM(nextEventYM), !nextEventYM, "db-calendar-jump-btn db-calendar-jump-next"),
    ),
  );
  const weekdayRow = el("div", { class: "db-calendar-weekdays", role: "row" },
    ...calendarWeekdayLabels(weekStart).map((label: string) => el("div", { class: "db-calendar-weekday", role: "columnheader" }, label)));
  const eventChip = (ev: any, iso: string) => {
    const before = ev.isRange && iso > ev.start;
    const after = ev.isRange && iso < ev.end;
    const cls = `db-calendar-event overall-calendar-event db-calendar-tone-${(ev.sourceIndex + ev.fieldIndex) % 6}${ev.recurring ? " db-calendar-event-recurring" : ""}${before ? " continues-before" : ""}${after ? " continues-after" : ""}`;
    const recurrenceNote = ev.recurring ? ` · repeats ${recurrenceSummary(ev.recurrence)}` : "";
    const title = `${ev.title} · ${ev.sourceTableName} · ${ev.fieldLabel}${ev.time ? ` ${ev.time}` : ""}${ev.isRange ? ` (${ev.start} → ${ev.end})` : ""}${recurrenceNote}`;
    return el("button", {
      class: cls, type: "button", title,
      onmousedown: (e: any) => e.stopPropagation(),
      onclick: (e: any) => { e.stopPropagation(); if (ev.page) void openElement("page", ev.page); },
    },
      el("span", { class: "db-calendar-event-head" },
        ev.time ? el("span", { class: "db-calendar-event-time" }, ev.time) : null,
        ev.recurring ? el("span", { class: "db-calendar-event-recur mi", title: `Repeats ${recurrenceSummary(ev.recurrence)}`, "aria-hidden": "true" }, "repeat") : null,
        el("span", { class: "db-calendar-event-title" }, ev.title),
      ),
      el("span", { class: "db-calendar-event-field overall-calendar-event-source" }, `${ev.sourceTableName} · ${ev.fieldLabel}`),
    );
  };
  const grid = el("div", { class: "db-calendar-grid", role: "grid" },
    weekdayRow,
    ...weeks.map((days, wi) => el("div", { class: "db-calendar-week", role: "row", "data-week": String(wi) },
      ...days.map((day) => {
        const dayEvents = eventsForDay(events as any, day.iso);
        return el("div", {
          class: `db-calendar-day${day.inMonth ? "" : " other-month"}${day.iso === today ? " today" : ""}`,
          role: "gridcell", "data-calendar-day": day.iso,
        },
          el("div", { class: "db-calendar-day-head" },
            el("span", { class: "db-calendar-day-num" }, String(day.day)),
            el("span", { class: "db-calendar-day-tools" },
              dayEvents.length ? el("span", { class: "db-calendar-day-count" }, String(dayEvents.length)) : null,
            ),
          ),
          el("div", { class: "db-calendar-events" }, ...dayEvents.map((ev: any) => eventChip(ev, day.iso))),
        );
      }),
    )),
  );
  const agendaDays = agendaDaysForMonth(events as any, viewYM.year, viewYM.month);
  const agenda = el("div", { class: "db-calendar-agenda", role: "list", "aria-label": "Agenda" },
    ...agendaDays.flatMap((day) => [
      el("div", { class: "db-agenda-day", role: "listitem", "data-agenda-day": day.iso },
        el("div", { class: "db-agenda-date" }, formatDateRegional(day.iso, state.meta.regional)),
        el("div", { class: "db-agenda-events" }, ...day.events.map((ev: any) => eventChip(ev, day.iso))),
      ),
    ]),
    ...(agendaDays.length ? [] : [el("div", { class: "db-agenda-empty" }, "No events this month.")]),
  );
  return el("main", { class: "main" },
    el("div", { class: "page-container library-page overall-calendar-page", style: "max-width:none" },
      ...header,
      sourceChips,
      el("div", { class: "tablewrap db-calendar-wrap overall-calendar-wrap" },
        el("div", { class: `db-calendar overall-calendar${agendaMode ? " db-calendar-agenda-view" : ""}`, "data-overall-calendar": "1" }, head, agendaMode ? agenda : grid),
      ),
    ),
  );
}
