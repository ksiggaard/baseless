// Settings → Regional formatting card.
import { DEFAULT_REGIONAL, normalizeRegional, formatNumber, formatDateRegional, REGIONAL_DATE_FORMATS } from "../number-format.js";
import type { SettingsContext } from "./settings-types.js";

export function renderRegionalSettingsCard(ctx: SettingsContext): any {
  const { el, state, api, showToast, render } = ctx;
  const region = normalizeRegional(state.meta.regional);
  const apply = async (patch: Record<string, unknown>) => {
    const r = await api.request("workspace_set_regional", patch);
    if (!r.ok) { showToast(`Regional settings failed: ${r.error}`); return; }
    state.meta.regional = normalizeRegional(r.result.regional);
    render();
  };
  const sel = (options: Array<[string, string]>, value: string, onChange: (v: string) => void) => {
    const s = el("select", { class: "form-input settings-select" }, ...options.map(([v, l]: [string, string]) => el("option", { value: v }, l)));
    s.value = value;
    s.addEventListener("change", () => onChange(s.value));
    return s;
  };
  const row = (label: string, control: any, hint?: string) => el("label", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, label, hint ? el("span", { class: "settings-regional-hint" }, hint) : null),
    control,
  );
  const thousandsOptions: Array<[string, string]> = [[",", "1,234,567 (comma)"], [".", "1.234.567 (dot)"], [" ", "1 234 567 (space)"], ["", "1234567 (none)"]];
  const preview = formatNumber(1234567.891, { decimals: 2 }, region) + "   ·   " + formatDateRegional("2026-12-19T14:05:00", region);
  return el("section", { class: "welcome-card settings-regional-card" },
    el("h2", { class: "welcome-h2" }, "Regional formatting"),
    el("p", { class: "welcome-p" }, "How numbers, dates and times are displayed across the workspace."),
    row("Decimal separator", sel([[".", ". (dot)"], [",", ", (comma)"]], region.decimal, (v: string) => {
      // If thousands currently equals the new decimal, swap it to the other separator.
      const thousands = v === region.thousands ? (v === "." ? "," : ".") : region.thousands;
      apply({ decimal: v, thousands });
    })),
    row("Thousands separator", sel(thousandsOptions, region.thousands, (v: string) => apply({ thousands: v }))),
    row("Default date format", sel(REGIONAL_DATE_FORMATS.map((f: any) => [f.id, f.label] as [string, string]), region.date_format, (v: string) => apply({ date_format: v }))),
    row("First day of week", sel([["1", "Monday"], ["0", "Sunday"]], String(region.week_start), (v: string) => apply({ week_start: Number(v) }))),
    row("Time format", sel([["1", "24-hour (14:05)"], ["0", "12-hour (2:05 PM)"]], region.time24 ? "1" : "0", (v: string) => apply({ time24: v === "1" }))),
    el("div", { class: "settings-regional-preview" }, "Preview: ", preview),
  );
}
