// Settings → Themes panel (themes, contrast, fonts, presets).
import { DEFAULT_THEME_SETTINGS, GENERAL_SCHEMES, CODE_SCHEMES, FONT_OPTIONS, CONTRAST_MIN, CONTRAST_MAX, SYSTEM_THEME_ID, generalScheme, highlightPaletteFor, resolveRandomTheme, saveThemePreset, removeThemePreset } from "../themes.js";
import type { SettingsContext } from "./settings-types.js";

export function renderThemeSettingsPanel(ctx: SettingsContext): any {
  const { el, state, render, showToast, updateTheme, persistThemePresets } = ctx;
  const theme = state.theme;
  const sel = (options: Array<[string, string]>, value: string, onChange: (v: string) => void, extra?: Record<string, any>) => {
    const s = el("select", { class: "form-input settings-select" }, ...options.map(([v, l]: [string, string]) => el("option", { value: v }, l)));
    s.value = value;
    s.addEventListener("change", () => onChange(s.value));
    return s;
  };
  const colorDots = (scheme: any) => el("span", { class: "theme-scheme-swatches", title: scheme.name },
    ...[scheme.bg, scheme.panel, scheme.line, scheme.accent, scheme.text, scheme.chip].map((c: any) =>
      el("span", { class: "theme-scheme-swatch", style: `background:${c}` })));
  const schemeSelect = (schemes: any[], value: string, onChange: (v: string) => void, { random = false, same = false, system = false }: { random?: boolean; same?: boolean; system?: boolean } = {}) => {
    const s = el("select", { class: "form-input settings-select" });
    if (random) {
      s.append(
        el("option", { value: "random" }, "Random theme"),
        el("option", { value: "random-light" }, "Random light theme"),
        el("option", { value: "random-dark" }, "Random dark theme"),
      );
    }
    if (system) s.append(el("option", { value: SYSTEM_THEME_ID }, "System (Omarchy)"));
    if (same) s.append(el("option", { value: "same" }, "Same as main theme"));
    const dark = schemes.filter((sc: any) => generalScheme(sc.id).dark);
    const light = schemes.filter((sc: any) => !generalScheme(sc.id).dark);
    for (const [label, list] of [["Dark", dark], ["Light", light]] as Array<[string, any[]]>) {
      if (!list.length) continue;
      s.append(el("optgroup", { label }, ...list.map((sc: any) => el("option", { value: sc.id }, sc.name))));
    }
    s.value = value;
    s.addEventListener("change", () => onChange(s.value));
    return s;
  };
  const generalModeValue = theme.generalRandom === "all" ? "random"
    : theme.generalRandom === "light" ? "random-light"
      : theme.generalRandom === "dark" ? "random-dark"
        : theme.general;
  const omarchyHint = state.omarchy.available
    ? ` System (Omarchy) follows the active Omarchy theme${state.omarchy.name ? ` (${state.omarchy.name})` : ""} and updates live.`
    : "";
  const generalRow = el("label", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, "General color scheme",
      el("span", { class: "settings-regional-hint" }, `App background, panels, borders, text and accent. Random options reroll on every app start within their grouping.${omarchyHint}`)),
    el("span", { class: "settings-select-wrap" },
      colorDots(generalScheme(theme.general)),
      schemeSelect(GENERAL_SCHEMES, generalModeValue, (v: string) => {
        if (v === "random" || v === "random-light" || v === "random-dark") {
          const mode = v === "random" ? "all" : v === "random-light" ? "light" : "dark";
          const picked = resolveRandomTheme({ ...state.theme, generalRandom: mode });
          updateTheme({ ...state.theme, general: picked.general, generalRandom: mode });
        } else {
          updateTheme({ ...state.theme, general: v, generalRandom: "" });
        }
        render();
      }, { random: true, system: state.omarchy.available }),
    ),
  );
  const codeRow = el("label", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, "Code color scheme",
      el("span", { class: "settings-regional-hint" }, "Syntax tokens and code block surface")),
    schemeSelect(CODE_SCHEMES, theme.code, (v: string) => {
      updateTheme({ ...state.theme, code: v });
      render();
    }, { same: true }),
  );
  const drawingRow = el("label", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, "Drawings color scheme",
      el("span", { class: "settings-regional-hint" }, "Canvas background, ink and highlight colors for drawing blocks")),
    schemeSelect(GENERAL_SCHEMES, theme.drawingTheme, (v: string) => {
      updateTheme({ ...state.theme, drawingTheme: v });
      render();
    }, { same: true }),
  );
  const graphRow = el("label", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, "Graphs layout color scheme",
      el("span", { class: "settings-regional-hint" }, "Layout, nodes and series colors for Mermaid graphs")),
    schemeSelect(GENERAL_SCHEMES, theme.graphTheme, (v: string) => {
      updateTheme({ ...state.theme, graphTheme: v });
      render();
    }, { same: true }),
  );
  const contrastValue = el("span", { class: "theme-contrast-value" }, `${theme.contrast}%`);
  const contrastInput = el("input", {
    class: "theme-contrast-slider",
    type: "range", min: String(CONTRAST_MIN), max: String(CONTRAST_MAX), step: "1",
    value: String(theme.contrast),
    "aria-label": "Theme contrast",
    title: "Adjust text, border and syntax contrast for the active schemes (100% = theme default)",
  });
  contrastInput.addEventListener("input", () => {
    updateTheme({ ...state.theme, contrast: Number(contrastInput.value) });
    contrastValue.textContent = `${state.theme.contrast}%`;
  });
  contrastInput.addEventListener("change", () => render());
  const contrastRow = el("div", { class: "settings-regional-row theme-contrast-row" },
    el("span", { class: "settings-regional-label" }, "Contrast",
      el("span", { class: "settings-regional-hint" }, "Push text, borders and syntax colors away from (or toward) the background — 100% is the theme's own balance")),
    el("span", { class: "theme-contrast-control" },
      el("span", { class: "theme-contrast-end" }, "Low"),
      contrastInput,
      el("span", { class: "theme-contrast-end" }, "High"),
      contrastValue,
    ),
  );
  const codePreview = el("pre", { class: "theme-code-preview" },
    el("code", {},
      el("span", { class: "hljs-keyword" }, "export function"), " ",
      el("span", { class: "hljs-title function_" }, "greet"), "(",
      el("span", { class: "hljs-params" }, "name"), ") {\n  ",
      el("span", { class: "hljs-keyword" }, "return"), " ",
      el("span", { class: "hljs-string" }, "`Hello ${name}`"), ";\n}\n",
      el("span", { class: "hljs-comment" }, "// 42 tokens, theme preview"),
    ),
  );
  const highlightPalette = highlightPaletteFor(theme);
  const highlightSwatches = el("div", { class: "theme-highlight-swatches" },
    ...highlightPalette.map((c: any) => el("button", {
      class: `theme-highlight-swatch${theme.highlightColor === c.id ? " sel" : ""}`,
      type: "button",
      title: `${c.label} (default)`,
      "aria-label": `${c.label} default highlight color`,
      style: `background:${c.hex}`,
      onclick: () => { updateTheme({ ...state.theme, highlightColor: c.id }); render(); },
    })),
  );
  const highlightPaletteRow = el("div", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, "Highlight palette",
      el("span", { class: "settings-regional-hint" }, "Theme-based derives ten highlight colors from the active theme's accent hue and a contrast-safe luminance in OKLCH; Color-blind friendly keeps the same ten color names but swaps the hues for an Okabe–Ito inspired set")),
    sel([["default", "Default"], ["theme", "Theme-based"], ["colorblind", "Color-blind friendly"]], theme.highlightPalette, (v: string) => {
      updateTheme({ ...state.theme, highlightPalette: v });
      render();
    }),
  );
  const fontOptions: Record<string, any[]> = state.fontOptions || FONT_OPTIONS;
  const fontRow = (label: string, hint: string, kind: string, fontKey: string, sizeKey: string) => {
    const opts: Array<[string, string]> = (fontOptions[kind] || []).map((f: any) => [f.id, f.label]);
    const sizeInput = el("input", {
      class: "form-input theme-size-input",
      type: "number", min: "8", max: "32", step: "1",
      value: String(theme[sizeKey]),
      "aria-label": `${label} size in pixels`,
    });
    sizeInput.addEventListener("change", () => {
      updateTheme({ ...state.theme, [sizeKey]: sizeInput.value });
      render();
    });
    return el("div", { class: "theme-font-row" },
      el("span", { class: "theme-font-label" }, label, el("span", { class: "theme-font-hint" }, hint)),
      el("span", { class: "theme-font-controls" },
        sel(opts, theme[fontKey], (v: string) => { updateTheme({ ...state.theme, [fontKey]: v }); render(); }),
        sizeInput,
        el("span", { class: "theme-size-unit" }, "px"),
      ),
      el("div", { class: `theme-font-preview ${kind}` }, "The quick brown fox jumps over 13 lazy dogs. 0123456789"),
    );
  };
  const savedList = el("div", { class: "theme-saved-list" },
    state.themePresets.length
      ? state.themePresets.map((p: any) => el("div", { class: "theme-saved-row" },
          el("span", { class: "theme-saved-name", title: p.name }, p.name),
          el("button", { class: "small-btn", type: "button", onclick: () => {
            updateTheme(resolveRandomTheme(p.settings));
            render();
            showToast(`Loaded theme “${p.name}”`);
          } }, "Load"),
          el("button", { class: "small-btn", type: "button", title: `Delete saved theme ${p.name}`, onclick: () => {
            state.themePresets = removeThemePreset(state.themePresets, p.name);
            persistThemePresets();
            render();
            showToast(`Deleted theme “${p.name}”`);
          } }, "Delete"),
        ))
      : el("div", { class: "theme-saved-empty" }, "No saved themes yet — configure the options above and save them under a name."),
  );
  const nameInput = el("input", { class: "form-input", type: "text", placeholder: "Theme name (e.g. My Work Theme)" });
  const savePreset = () => {
    const name = nameInput.value.trim();
    if (!name) { showToast("Theme name is required"); nameInput.focus(); return; }
    state.themePresets = saveThemePreset(state.themePresets, name, state.theme);
    persistThemePresets();
    render();
    showToast(`Saved theme “${name}”`);
  };
  nameInput.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); savePreset(); } });

  return [
    el("section", { class: "welcome-card themes-card" },
      el("h2", { class: "welcome-h2" }, "Themes"),
      el("p", { class: "welcome-p" }, "Appearance is stored on this computer and applies to every workspace. Changes take effect immediately."),
      el("div", { class: "themes-subhead" }, "Color schemes"),
      generalRow,
      codeRow,
      drawingRow,
      graphRow,
      contrastRow,
      codePreview,
      el("div", { class: "themes-subhead" }, "Default highlight color"),
      el("p", { class: "form-hint" }, "Used by the highlight button and for plain marks without an explicit color. Other colors remain available from the ▾ palette."),
      highlightSwatches,
      highlightPaletteRow,
      el("div", { class: "themes-subhead" }, "Typography"),
      el("p", { class: "form-hint" }, state.fontSource
        ? `Font choices are the ${(fontOptions.mono?.length || 0) + (fontOptions.serif?.length || 0) + (fontOptions.sans?.length || 0) - 3} font families installed on this system (plus the System defaults).`
        : "Could not enumerate system fonts — showing curated font stacks instead."),
      fontRow("Monospace", "Code blocks, inline code and formulas", "mono", "monoFont", "monoSize"),
      fontRow("Serif", "Pages using the Serif view font", "serif", "serifFont", "serifSize"),
      fontRow("Sans serif", "App UI and pages using the Sans Serif view font", "sans", "sansFont", "sansSize"),
    ),
    el("section", { class: "welcome-card themes-card" },
      el("h2", { class: "welcome-h2" }, "Saved themes"),
      el("p", { class: "welcome-p" }, "Save the current configuration under a name to switch back to it later. Saving an existing name overwrites it."),
      el("div", { class: "theme-save-row" },
        nameInput,
        el("button", { class: "small-btn primary", type: "button", onclick: savePreset }, "Save current theme"),
      ),
      savedList,
      el("div", { class: "welcome-actions" },
        el("button", { class: "small-btn", type: "button", onclick: () => {
          updateTheme({ ...DEFAULT_THEME_SETTINGS });
          render();
          showToast("Theme reset to default");
        } }, "Return to default"),
      ),
    ),
  ];
}
