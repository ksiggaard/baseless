// Themes: app color schemes, code syntax schemes, default highlight color,
// font families/sizes and named saved presets. Pure data + helpers (no DOM),
// consumed by app.js which writes themeCssVars() onto :root.

export const GENERAL_SCHEMES = [
  {
    id: "baseless", name: "Baseless", dark: true,
    bg: "#12141a", panel: "#181b22", line: "#262a33", text: "#e6e8ee", muted: "#8b90a0",
    accent: "#6f8cff", chip: "#232838", hover: "#1f2430", selected: "#232a3d",
    topbar: "#1a1d24", panelAlt: "#171a21", lineStrong: "#39404f", input: "#1c2029",
    lineSoft: "#2c313c", bgDeep: "#14161c",
  },
  {
    id: "one-dark", name: "One Dark", dark: true,
    bg: "#282c34", panel: "#21252b", line: "#3a3f4b", text: "#abb2bf", muted: "#7f848e",
    accent: "#61afef", chip: "#2c313a", hover: "#2f343f", selected: "#3a4150",
    topbar: "#21252b", panelAlt: "#1f2329", lineStrong: "#4b5263", input: "#2c313a",
    lineSoft: "#353b45", bgDeep: "#1e2227",
  },
  {
    id: "dracula", name: "Dracula", dark: true,
    bg: "#282a36", panel: "#21222c", line: "#44475a", text: "#f8f8f2", muted: "#6272a4",
    accent: "#bd93f9", chip: "#343746", hover: "#2f313e", selected: "#44475a",
    topbar: "#21222c", panelAlt: "#1e1f29", lineStrong: "#6272a4", input: "#343746",
    lineSoft: "#3b3d4a", bgDeep: "#191a21",
  },
  {
    id: "nord", name: "Nord", dark: true,
    bg: "#2e3440", panel: "#343b48", line: "#434c5e", text: "#e5e9f0", muted: "#8f9bb0",
    accent: "#88c0d0", chip: "#3b4252", hover: "#3b4252", selected: "#434c5e",
    topbar: "#2b303a", panelAlt: "#2a303b", lineStrong: "#4c566a", input: "#3b4252",
    lineSoft: "#3b4252", bgDeep: "#252a33",
  },
  {
    id: "tokyo-night", name: "Tokyo Night", dark: true,
    bg: "#1a1b26", panel: "#16161e", line: "#292e42", text: "#c0caf5", muted: "#565f89",
    accent: "#7aa2f7", chip: "#24283b", hover: "#1f2335", selected: "#283457",
    topbar: "#16161e", panelAlt: "#16161e", lineStrong: "#3b4261", input: "#24283b",
    lineSoft: "#292e42", bgDeep: "#13141c",
  },
  {
    id: "catppuccin-mocha", name: "Catppuccin Mocha", dark: true,
    bg: "#1e1e2e", panel: "#181825", line: "#313244", text: "#cdd6f4", muted: "#a6adc8",
    accent: "#cba6f7", chip: "#313244", hover: "#262637", selected: "#313244",
    topbar: "#181825", panelAlt: "#181825", lineStrong: "#45475a", input: "#262637",
    lineSoft: "#313244", bgDeep: "#11111b",
  },
  {
    id: "catppuccin-latte", name: "Catppuccin Latte", dark: false,
    bg: "#eff1f5", panel: "#e6e9ef", line: "#bcc0cc", text: "#4c4f69", muted: "#6c6f85",
    accent: "#8839ef", chip: "#ccd0da", hover: "#dce0e8", selected: "#bcc0cc",
    topbar: "#e6e9ef", panelAlt: "#dce0e8", lineStrong: "#9ca0b0", input: "#ccd0da",
    lineSoft: "#ccd0da", bgDeep: "#e6e9ef",
  },
  {
    id: "gruvbox-dark", name: "Gruvbox Dark", dark: true,
    bg: "#282828", panel: "#1d2021", line: "#3c3836", text: "#ebdbb2", muted: "#a89984",
    accent: "#fabd2f", chip: "#3c3836", hover: "#2f2f2f", selected: "#504945",
    topbar: "#1d2021", panelAlt: "#1d2021", lineStrong: "#665c54", input: "#32302f",
    lineSoft: "#3c3836", bgDeep: "#1d2021",
  },
  {
    id: "solarized-dark", name: "Solarized Dark", dark: true,
    bg: "#002b36", panel: "#073642", line: "#29444d", text: "#93a1a1", muted: "#657b83",
    accent: "#268bd2", chip: "#073642", hover: "#03303b", selected: "#0a4a58",
    topbar: "#073642", panelAlt: "#073642", lineStrong: "#586e75", input: "#0a3f4b",
    lineSoft: "#0f4d59", bgDeep: "#00252f",
  },
  {
    id: "solarized-light", name: "Solarized Light", dark: false,
    bg: "#fdf6e3", panel: "#eee8d5", line: "#d3cbb7", text: "#586e75", muted: "#839496",
    accent: "#268bd2", chip: "#e6dfcb", hover: "#f4eedb", selected: "#ddd6c1",
    topbar: "#eee8d5", panelAlt: "#eee8d5", lineStrong: "#b8b29e", input: "#e9e2cf",
    lineSoft: "#ded7c3", bgDeep: "#f3ecd8",
  },
  {
    id: "monokai", name: "Monokai", dark: true,
    bg: "#272822", panel: "#1e1f1c", line: "#3e3d32", text: "#f8f8f2", muted: "#90908a",
    accent: "#a6e22e", chip: "#33342b", hover: "#2e2f27", selected: "#414339",
    topbar: "#1e1f1c", panelAlt: "#1e1f1c", lineStrong: "#57584f", input: "#33342b",
    lineSoft: "#3a3b31", bgDeep: "#1e1f1c",
  },
  {
    id: "github-dark", name: "GitHub Dark", dark: true,
    bg: "#0d1117", panel: "#161b22", line: "#30363d", text: "#c9d1d9", muted: "#8b949e",
    accent: "#58a6ff", chip: "#21262d", hover: "#161b22", selected: "#282e36",
    topbar: "#161b22", panelAlt: "#161b22", lineStrong: "#484f58", input: "#21262d",
    lineSoft: "#30363d", bgDeep: "#010409",
  },
  {
    id: "github-light", name: "GitHub Light", dark: false,
    bg: "#ffffff", panel: "#f6f8fa", line: "#d0d7de", text: "#24292f", muted: "#57606a",
    accent: "#0969da", chip: "#eaeef2", hover: "#f3f4f6", selected: "#dfe5eb",
    topbar: "#f6f8fa", panelAlt: "#f6f8fa", lineStrong: "#afb8c1", input: "#eaeef2",
    lineSoft: "#d8dee4", bgDeep: "#f6f8fa",
  },
  {
    id: "bleink", name: "Bleink", dark: false, eink: true,
    bg: "#ffffff", panel: "#ffffff", line: "#1f1f1f", text: "#0a0a0a", muted: "#555555",
    accent: "#174a7e", chip: "#f2f2f2", hover: "#f3f3f3", selected: "#e4edf5",
    topbar: "#ffffff", panelAlt: "#fafafa", lineStrong: "#000000", input: "#ffffff",
    lineSoft: "#b0b0b0", bgDeep: "#ffffff",
  },
  {
    id: "rose-pine", name: "Rosé Pine", dark: true,
    bg: "#191724", panel: "#1f1d2e", line: "#26233a", text: "#e0def4", muted: "#908caa",
    accent: "#c4a7e7", chip: "#26233a", hover: "#21202e", selected: "#403d52",
    topbar: "#1f1d2e", panelAlt: "#1f1d2e", lineStrong: "#524f67", input: "#26233a",
    lineSoft: "#2a273f", bgDeep: "#16141f",
  },
  {
    id: "everforest-dark", name: "Everforest Dark", dark: true,
    bg: "#2d353b", panel: "#333c43", line: "#475258", text: "#d3c6aa", muted: "#9da9a0",
    accent: "#a7c080", chip: "#3d484d", hover: "#343f44", selected: "#475258",
    topbar: "#333c43", panelAlt: "#2f383e", lineStrong: "#5c6a72", input: "#3d484d",
    lineSoft: "#3d484d", bgDeep: "#272e33",
  },
  {
    id: "ayu-mirage", name: "Ayu Mirage", dark: true,
    bg: "#1f2430", panel: "#1a1f29", line: "#323844", text: "#cccac2", muted: "#707a8c",
    accent: "#ffcc66", chip: "#242936", hover: "#252b38", selected: "#2d3546",
    topbar: "#1a1f29", panelAlt: "#1a1f29", lineStrong: "#3d4556", input: "#242936",
    lineSoft: "#2b3240", bgDeep: "#171b24",
  },
  {
    id: "night-owl", name: "Night Owl", dark: true,
    bg: "#011627", panel: "#01111d", line: "#122d42", text: "#d6deeb", muted: "#637777",
    accent: "#82aaff", chip: "#0b2942", hover: "#0b253a", selected: "#1d3b53",
    topbar: "#01111d", panelAlt: "#01111d", lineStrong: "#1d3b53", input: "#0b2942",
    lineSoft: "#122d42", bgDeep: "#010e1a",
  },
];

export const CODE_SCHEMES = [
  {
    id: "baseless", name: "Baseless",
    bg: "#191c24", gutter: "#161920", text: "#d7dae3", keyword: "#c792ea", string: "#a5d6a7",
    number: "#f78c6c", comment: "#6e7787", func: "#82aaff", type: "#ffcb6b", tag: "#f07178",
    attr: "#f07178", params: "#c3c7d3", operator: "#89ddff", meta: "#82aaff", property: "#80cbc4", deletion: "#ff7b7b",
  },
  {
    id: "one-dark", name: "One Dark",
    bg: "#282c34", gutter: "#21252b", text: "#abb2bf", keyword: "#c678dd", string: "#98c379",
    number: "#d19a66", comment: "#5c6370", func: "#61afef", type: "#e5c07b", tag: "#e06c75",
    attr: "#d19a66", params: "#abb2bf", operator: "#56b6c2", meta: "#61afef", property: "#e06c75", deletion: "#e06c75",
  },
  {
    id: "dracula", name: "Dracula",
    bg: "#282a36", gutter: "#21222c", text: "#f8f8f2", keyword: "#ff79c6", string: "#f1fa8c",
    number: "#bd93f9", comment: "#6272a4", func: "#50fa7b", type: "#8be9fd", tag: "#ff79c6",
    attr: "#50fa7b", params: "#f8f8f2", operator: "#ff79c6", meta: "#f1fa8c", property: "#66d9ef", deletion: "#ff5555",
  },
  {
    id: "nord", name: "Nord",
    bg: "#2e3440", gutter: "#272c36", text: "#d8dee9", keyword: "#81a1c1", string: "#a3be8c",
    number: "#b48ead", comment: "#616e88", func: "#88c0d0", type: "#8fbcbb", tag: "#81a1c1",
    attr: "#d8dee9", params: "#d8dee9", operator: "#81a1c1", meta: "#5e81ac", property: "#88c0d0", deletion: "#bf616a",
  },
  {
    id: "tokyo-night", name: "Tokyo Night",
    bg: "#1a1b26", gutter: "#16161e", text: "#c0caf5", keyword: "#bb9af7", string: "#9ece6a",
    number: "#ff9e64", comment: "#565f89", func: "#7aa2f7", type: "#2ac3de", tag: "#f7768e",
    attr: "#73daca", params: "#c0caf5", operator: "#89ddff", meta: "#7dcfff", property: "#7aa2f7", deletion: "#f7768e",
  },
  {
    id: "catppuccin-mocha", name: "Catppuccin Mocha",
    bg: "#1e1e2e", gutter: "#181825", text: "#cdd6f4", keyword: "#cba6f7", string: "#a6e3a1",
    number: "#fab387", comment: "#6c7086", func: "#89b4fa", type: "#f9e2af", tag: "#f38ba8",
    attr: "#89dceb", params: "#cdd6f4", operator: "#89dceb", meta: "#f5c2e7", property: "#94e2d5", deletion: "#f38ba8",
  },
  {
    id: "catppuccin-latte", name: "Catppuccin Latte",
    bg: "#eff1f5", gutter: "#e6e9ef", text: "#4c4f69", keyword: "#8839ef", string: "#40a02b",
    number: "#fe640b", comment: "#9ca0b0", func: "#1e66f5", type: "#df8e1d", tag: "#d20f39",
    attr: "#179299", params: "#4c4f69", operator: "#179299", meta: "#ea76cb", property: "#179299", deletion: "#d20f39",
  },
  {
    id: "gruvbox-dark", name: "Gruvbox Dark",
    bg: "#282828", gutter: "#1d2021", text: "#ebdbb2", keyword: "#fb4934", string: "#b8bb26",
    number: "#d3869b", comment: "#928374", func: "#fabd2f", type: "#8ec07c", tag: "#fb4934",
    attr: "#fabd2f", params: "#ebdbb2", operator: "#fe8019", meta: "#d3869b", property: "#83a598", deletion: "#fb4934",
  },
  {
    id: "solarized-dark", name: "Solarized Dark",
    bg: "#002b36", gutter: "#073642", text: "#93a1a1", keyword: "#859900", string: "#2aa198",
    number: "#d33682", comment: "#586e75", func: "#268bd2", type: "#b58900", tag: "#268bd2",
    attr: "#b58900", params: "#93a1a1", operator: "#859900", meta: "#cb4b16", property: "#2aa198", deletion: "#dc322f",
  },
  {
    id: "solarized-light", name: "Solarized Light",
    bg: "#fdf6e3", gutter: "#eee8d5", text: "#586e75", keyword: "#859900", string: "#2aa198",
    number: "#d33682", comment: "#93a1a1", func: "#268bd2", type: "#b58900", tag: "#268bd2",
    attr: "#b58900", params: "#586e75", operator: "#859900", meta: "#cb4b16", property: "#2aa198", deletion: "#dc322f",
  },
  {
    id: "monokai", name: "Monokai",
    bg: "#272822", gutter: "#1e1f1c", text: "#f8f8f2", keyword: "#f92672", string: "#e6db74",
    number: "#ae81ff", comment: "#75715e", func: "#a6e22e", type: "#66d9ef", tag: "#f92672",
    attr: "#a6e22e", params: "#f8f8f2", operator: "#f92672", meta: "#ae81ff", property: "#66d9ef", deletion: "#f92672",
  },
  {
    id: "github-dark", name: "GitHub Dark",
    bg: "#0d1117", gutter: "#161b22", text: "#c9d1d9", keyword: "#ff7b72", string: "#a5d6ff",
    number: "#79c0ff", comment: "#8b949e", func: "#d2a8ff", type: "#ffa657", tag: "#7ee787",
    attr: "#79c0ff", params: "#c9d1d9", operator: "#ff7b72", meta: "#79c0ff", property: "#79c0ff", deletion: "#ffa198",
  },
  {
    id: "github-light", name: "GitHub Light",
    bg: "#ffffff", gutter: "#f6f8fa", text: "#24292f", keyword: "#cf222e", string: "#0a3069",
    number: "#0550ae", comment: "#6e7781", func: "#8250df", type: "#953800", tag: "#116329",
    attr: "#0550ae", params: "#24292f", operator: "#cf222e", meta: "#0550ae", property: "#0550ae", deletion: "#82071e",
  },
  {
    id: "bleink", name: "Bleink",
    bg: "#ffffff", gutter: "#f4f4f4", text: "#111111", keyword: "#1a3f6b", string: "#1f5c3a",
    number: "#7a3e00", comment: "#5b5b5b", func: "#4a2e6f", type: "#6b4a00", tag: "#7f1d1d",
    attr: "#1f5c3a", params: "#111111", operator: "#333333", meta: "#4b5563", property: "#1a3f6b", deletion: "#7f1d1d",
  },
  {
    id: "rose-pine", name: "Rosé Pine",
    bg: "#191724", gutter: "#1f1d2e", text: "#e0def4", keyword: "#31748f", string: "#f6c177",
    number: "#eb6f92", comment: "#6e6a86", func: "#c4a7e7", type: "#9ccfd8", tag: "#eb6f92",
    attr: "#c4a7e7", params: "#e0def4", operator: "#9ccfd8", meta: "#f6c177", property: "#9ccfd8", deletion: "#eb6f92",
  },
  {
    id: "everforest-dark", name: "Everforest Dark",
    bg: "#2d353b", gutter: "#272e33", text: "#d3c6aa", keyword: "#e67e80", string: "#a7c080",
    number: "#d699b6", comment: "#859289", func: "#a7c080", type: "#dbbc7f", tag: "#e69875",
    attr: "#83c092", params: "#d3c6aa", operator: "#e69875", meta: "#d699b6", property: "#83c092", deletion: "#e67e80",
  },
  {
    id: "ayu-mirage", name: "Ayu Mirage",
    bg: "#1f2430", gutter: "#1a1f29", text: "#cccac2", keyword: "#ffa759", string: "#d5ff80",
    number: "#dfbfff", comment: "#5c6773", func: "#ffd173", type: "#73d0ff", tag: "#f28779",
    attr: "#ffd173", params: "#cccac2", operator: "#f29e74", meta: "#ffcc66", property: "#95e6cb", deletion: "#f28779",
  },
  {
    id: "night-owl", name: "Night Owl",
    bg: "#011627", gutter: "#01111d", text: "#d6deeb", keyword: "#c792ea", string: "#ecc48d",
    number: "#f78c6c", comment: "#637777", func: "#82aaff", type: "#addb67", tag: "#7fdbca",
    attr: "#addb67", params: "#d6deeb", operator: "#7fdbca", meta: "#82aaff", property: "#7fdbca", deletion: "#ef5350",
  },
];

const DEFAULT_HIGHLIGHT_COLORS = [
  { id: "yellow", label: "Yellow", hex: "#ffe57a" },
  { id: "orange", label: "Orange", hex: "#ffb86b" },
  { id: "red", label: "Red", hex: "#ff7b7b" },
  { id: "pink", label: "Pink", hex: "#ff9ed8" },
  { id: "purple", label: "Purple", hex: "#c9a3ff" },
  { id: "blue", label: "Blue", hex: "#8fb8ff" },
  { id: "cyan", label: "Cyan", hex: "#7fe3ef" },
  { id: "green", label: "Green", hex: "#8fe39a" },
  { id: "gray", label: "Gray", hex: "#c3c7d3" },
  { id: "brown", label: "Brown", hex: "#d9a57a" },
];

// Color-blind-friendly highlights keep the same ten names (so existing marks
// are untouched) but swap the hues for an Okabe–Ito / Dark2 inspired set.
const COLORBLIND_HIGHLIGHT_COLORS = [
  { id: "yellow", label: "Yellow", hex: "#f0e442" },
  { id: "orange", label: "Orange", hex: "#e69f00" },
  { id: "red", label: "Red", hex: "#d55e00" },
  { id: "pink", label: "Pink", hex: "#cc79a7" },
  { id: "purple", label: "Purple", hex: "#7570b3" },
  { id: "blue", label: "Blue", hex: "#0072b2" },
  { id: "cyan", label: "Cyan", hex: "#56b4e9" },
  { id: "green", label: "Green", hex: "#009e73" },
  { id: "gray", label: "Gray", hex: "#999999" },
  { id: "brown", label: "Brown", hex: "#a6761d" },
];

export const HIGHLIGHT_PALETTES = {
  default: DEFAULT_HIGHLIGHT_COLORS,
  colorblind: COLORBLIND_HIGHLIGHT_COLORS,
};

export const THEME_HIGHLIGHT_COLORS = HIGHLIGHT_PALETTES.default;

export const FONT_OPTIONS = {
  mono: [
    { id: "system", label: "System Mono", stack: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
    { id: "jetbrains", label: "JetBrains Mono", stack: '"JetBrains Mono", "Fira Code", ui-monospace, monospace' },
    { id: "fira", label: "Fira Code", stack: '"Fira Code", "JetBrains Mono", ui-monospace, monospace' },
    { id: "cascadia", label: "Cascadia Code", stack: '"Cascadia Code", "Cascadia Mono", ui-monospace, monospace' },
    { id: "source-code-pro", label: "Source Code Pro", stack: '"Source Code Pro", ui-monospace, monospace' },
    { id: "ibm-plex-mono", label: "IBM Plex Mono", stack: '"IBM Plex Mono", ui-monospace, monospace' },
    { id: "hack", label: "Hack", stack: 'Hack, ui-monospace, monospace' },
    { id: "iosevka", label: "Iosevka", stack: 'Iosevka, "Iosevka Term", ui-monospace, monospace' },
    { id: "victor-mono", label: "Victor Mono", stack: '"Victor Mono", ui-monospace, monospace' },
    { id: "geist-mono", label: "Geist Mono", stack: '"Geist Mono", ui-monospace, monospace' },
    { id: "ubuntu-mono", label: "Ubuntu Mono", stack: '"Ubuntu Mono", ui-monospace, monospace' },
    { id: "dejavu-mono", label: "DejaVu Sans Mono", stack: '"DejaVu Sans Mono", ui-monospace, monospace' },
  ],
  serif: [
    { id: "system", label: "System Serif", stack: 'Georgia, "Iowan Old Style", "Times New Roman", serif' },
    { id: "iowan", label: "Iowan Old Style", stack: '"Iowan Old Style", "Palatino Linotype", Georgia, serif' },
    { id: "charter", label: "Charter", stack: 'Charter, "Bitstream Charter", Georgia, serif' },
    { id: "palatino", label: "Palatino", stack: '"Palatino Linotype", Palatino, "Book Antiqua", serif' },
    { id: "baskerville", label: "Baskerville", stack: 'Baskerville, "Libre Baskerville", Georgia, serif' },
    { id: "libre-baskerville", label: "Libre Baskerville", stack: '"Libre Baskerville", Georgia, serif' },
    { id: "source-serif", label: "Source Serif 4", stack: '"Source Serif 4", "Source Serif Pro", Georgia, serif' },
    { id: "newsreader", label: "Newsreader", stack: 'Newsreader, Georgia, serif' },
    { id: "lora", label: "Lora", stack: 'Lora, Georgia, serif' },
    { id: "merriweather", label: "Merriweather", stack: 'Merriweather, Georgia, serif' },
    { id: "crimson", label: "Crimson Pro", stack: '"Crimson Pro", "Crimson Text", Georgia, serif' },
    { id: "literata", label: "Literata", stack: 'Literata, Georgia, serif' },
    { id: "plex-serif", label: "IBM Plex Serif", stack: '"IBM Plex Serif", Georgia, serif' },
    { id: "times", label: "Times New Roman", stack: '"Times New Roman", Times, serif' },
  ],
  sans: [
    { id: "system", label: "System UI", stack: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
    { id: "inter", label: "Inter", stack: 'Inter, system-ui, -apple-system, sans-serif' },
    { id: "geist", label: "Geist", stack: 'Geist, Inter, system-ui, sans-serif' },
    { id: "ibm-plex-sans", label: "IBM Plex Sans", stack: '"IBM Plex Sans", system-ui, sans-serif' },
    { id: "source-sans", label: "Source Sans 3", stack: '"Source Sans 3", "Source Sans Pro", system-ui, sans-serif' },
    { id: "noto-sans", label: "Noto Sans", stack: '"Noto Sans", system-ui, sans-serif' },
    { id: "dejavu-sans", label: "DejaVu Sans", stack: '"DejaVu Sans", system-ui, sans-serif' },
    { id: "liberation-sans", label: "Liberation Sans", stack: '"Liberation Sans", Arial, sans-serif' },
    { id: "ubuntu", label: "Ubuntu", stack: 'Ubuntu, system-ui, sans-serif' },
    { id: "cantarell", label: "Cantarell", stack: 'Cantarell, system-ui, sans-serif' },
    { id: "roboto", label: "Roboto", stack: 'Roboto, system-ui, sans-serif' },
    { id: "open-sans", label: "Open Sans", stack: '"Open Sans", system-ui, sans-serif' },
    { id: "lato", label: "Lato", stack: 'Lato, system-ui, sans-serif' },
    { id: "atkinson", label: "Atkinson Hyperlegible", stack: '"Atkinson Hyperlegible", system-ui, sans-serif' },
  ],
};

export const DEFAULT_THEME_SETTINGS = Object.freeze({
  general: "baseless",
  code: "baseless",
  highlightColor: "yellow",
  highlightPalette: "default",
  monoFont: "system",
  monoSize: 13,
  serifFont: "system",
  serifSize: 14,
  sansFont: "system",
  sansSize: 14,
  contrast: 100,
});

const FONT_SIZE_MIN = 8;
const FONT_SIZE_MAX = 32;
export const CONTRAST_MIN = 70;
export const CONTRAST_MAX = 140;
export const CONTRAST_DEFAULT = 100;

function clampSize(v, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(FONT_SIZE_MIN, Math.min(FONT_SIZE_MAX, Math.round(n)));
}

function clampContrast(v, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(CONTRAST_MIN, Math.min(CONTRAST_MAX, Math.round(n)));
}

function hexToRgb(hex) {
  const h = String(hex || "").replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}
function mixColor(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  if (!ca || !cb) return a;
  return rgbToHex(ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t);
}
/** Adjust a foreground color's contrast against `bg`: positive contrast mixes
 *  toward white (dark themes) / black (light themes), negative toward `bg`. */
function adjustContrast(hex, contrast, dark, bg, strength = 0.7) {
  if (!hex || contrast === CONTRAST_DEFAULT) return hex;
  const delta = (contrast - CONTRAST_DEFAULT) / 100;
  if (delta > 0) return mixColor(hex, dark ? "#ffffff" : "#000000", Math.min(0.8, delta * strength));
  return mixColor(hex, bg, Math.min(0.8, -delta * strength));
}

function contrastGeneral(g, contrast) {
  if (contrast === CONTRAST_DEFAULT) return g;
  const fg = (k, strength) => adjustContrast(g[k], contrast, g.dark, g.bg, strength);
  return {
    ...g,
    text: fg("text", 0.6),
    muted: fg("muted", 0.9),
    accent: fg("accent", 0.55),
    line: fg("line", 0.8),
    lineStrong: fg("lineStrong", 0.8),
    lineSoft: fg("lineSoft", 0.8),
  };
}

function contrastCode(c, contrast, dark) {
  if (contrast === CONTRAST_DEFAULT) return c;
  const out = { ...c };
  for (const k of ["text", "keyword", "string", "number", "comment", "func", "type", "tag", "attr", "params", "operator", "meta", "property", "deletion"]) {
    out[k] = adjustContrast(c[k], contrast, dark, c.bg, k === "comment" ? 0.9 : 0.55);
  }
  return out;
}

function pickId(list, id, fallback) {
  return list.some((x) => x.id === id) ? id : fallback;
}

function pickFontId(options, id, fallback, allowUnknownSystem) {
  if (options.some((f) => f.id === id)) return id;
  if (allowUnknownSystem && typeof id === "string" && /^sys-[a-z0-9-]+$/.test(id)) return id;
  return fallback;
}

/** Validate/sanitise font options: three categories, each starting with the
 *  built-in System default. Invalid/missing categories fall back to the
 *  curated static lists. */
export function normalizeFontOptions(raw) {
  const out = {};
  for (const kind of ["mono", "serif", "sans"]) {
    const list = raw && Array.isArray(raw[kind]) ? raw[kind] : null;
    const valid = (list || []).filter((f) => f && typeof f.id === "string" && f.id && typeof f.label === "string" && f.label && typeof f.stack === "string" && f.stack);
    if (!valid.length) { out[kind] = FONT_OPTIONS[kind]; continue; }
    const base = FONT_OPTIONS[kind][0];
    if (!valid.some((f) => f.id === "system")) valid.unshift(base);
    const seen = new Set();
    out[kind] = valid.filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
  }
  return out;
}

export function normalizeThemeSettings(raw, fontOptions = null) {
  const r = raw && typeof raw === "object" ? raw : {};
  const fonts = fontOptions || FONT_OPTIONS;
  const allowUnknownSystem = !fontOptions;
  return {
    general: pickId(GENERAL_SCHEMES, r.general, DEFAULT_THEME_SETTINGS.general),
    code: pickId(CODE_SCHEMES, r.code, DEFAULT_THEME_SETTINGS.code),
    highlightColor: pickId(THEME_HIGHLIGHT_COLORS, r.highlightColor, DEFAULT_THEME_SETTINGS.highlightColor),
    highlightPalette: Object.prototype.hasOwnProperty.call(HIGHLIGHT_PALETTES, r.highlightPalette) ? r.highlightPalette : DEFAULT_THEME_SETTINGS.highlightPalette,
    monoFont: pickFontId(fonts.mono, r.monoFont, DEFAULT_THEME_SETTINGS.monoFont, allowUnknownSystem),
    monoSize: clampSize(r.monoSize, DEFAULT_THEME_SETTINGS.monoSize),
    serifFont: pickFontId(fonts.serif, r.serifFont, DEFAULT_THEME_SETTINGS.serifFont, allowUnknownSystem),
    serifSize: clampSize(r.serifSize, DEFAULT_THEME_SETTINGS.serifSize),
    sansFont: pickFontId(fonts.sans, r.sansFont, DEFAULT_THEME_SETTINGS.sansFont, allowUnknownSystem),
    sansSize: clampSize(r.sansSize, DEFAULT_THEME_SETTINGS.sansSize),
    contrast: clampContrast(r.contrast, DEFAULT_THEME_SETTINGS.contrast),
  };
}

export function generalScheme(id) {
  return GENERAL_SCHEMES.find((s) => s.id === id) || GENERAL_SCHEMES[0];
}
export function codeScheme(id) {
  return CODE_SCHEMES.find((s) => s.id === id) || CODE_SCHEMES[0];
}

function fontStack(kind, id, options = FONT_OPTIONS) {
  const opts = (options && options[kind]) || FONT_OPTIONS[kind] || [];
  return (opts.find((f) => f.id === id) || opts[0] || FONT_OPTIONS[kind][0]).stack;
}

/** CSS custom properties implementing a theme: general colors, code panel +
 *  syntax tokens, default highlight background and the three font families/sizes. */
export function themeCssVars(raw, fontOptions = FONT_OPTIONS) {
  const s = normalizeThemeSettings(raw, fontOptions);
  const baseG = generalScheme(s.general);
  const g = contrastGeneral(baseG, s.contrast);
  const c = contrastCode(codeScheme(s.code), s.contrast, baseG.dark);
  const palette = HIGHLIGHT_PALETTES[s.highlightPalette] || THEME_HIGHLIGHT_COLORS;
  const hl = (palette.find((h) => h.id === s.highlightColor) || palette[0]).hex;
  const highlightVars = Object.fromEntries(palette.map((h) => [`--hl-${h.id}`, h.hex]));
  // Semantic status text colours that meet WCAG AA contrast on both the
  // page background and panel surfaces in dark and light themes.
  const semantic = baseG.dark
    ? { danger: "#ff9b9b", success: "#7ee2a8", warning: "#f0c36d" }
    : { danger: "#b42318", success: "#116329", warning: "#9a6700" };
  return {
    "--bg": g.bg, "--panel": g.panel, "--line": g.line, "--text": g.text, "--muted": g.muted,
    "--accent": g.accent, "--chip": g.chip, "--hover": g.hover, "--selected": g.selected,
    "--topbar": g.topbar, "--panel-alt": g.panelAlt, "--line-strong": g.lineStrong,
    "--input": g.input, "--line-soft": g.lineSoft, "--bg-deep": g.bgDeep,
    "--danger": semantic.danger, "--success": semantic.success, "--warning": semantic.warning,
    "--code-panel": c.bg, "--code-gutter": c.gutter, "--code-text": c.text,
    "--code-keyword": c.keyword, "--code-string": c.string, "--code-number": c.number,
    "--code-comment": c.comment, "--code-func": c.func, "--code-type": c.type,
    "--code-tag": c.tag, "--code-attr": c.attr, "--code-params": c.params,
    "--code-operator": c.operator, "--code-meta": c.meta, "--code-property": c.property,
    "--code-deletion": c.deletion,
    ...highlightVars,
    "--hl-default-bg": hl,
    "--font-mono": fontStack("mono", s.monoFont, fontOptions),
    "--font-serif": fontStack("serif", s.serifFont, fontOptions),
    "--font-sans": fontStack("sans", s.sansFont, fontOptions),
    "--font-size-mono": `${s.monoSize}px`,
    "--font-size-serif": `${s.serifSize}px`,
    "--font-size-sans": `${s.sansSize}px`,
  };
}

/** Welcome-page picker: the default Baseless theme plus three random others,
 *  guaranteeing at least one light theme. Returns scheme objects in display order. */
export function pickWelcomeThemes(random = Math.random, schemes = GENERAL_SCHEMES) {
  const list = Array.isArray(schemes) && schemes.length ? schemes : GENERAL_SCHEMES;
  const def = list.find((s) => s.id === "baseless") || list[0];
  const pool = list.filter((s) => s !== def);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picks = pool.slice(0, 3);
  if (picks.length && !picks.some((s) => s.dark === false)) {
    const lights = pool.filter((s) => s.dark === false && !picks.includes(s));
    if (lights.length) picks[picks.length - 1] = lights[Math.floor(random() * lights.length)] || lights[0];
  }
  return [def, ...picks];
}

/** Normalise saved named presets (unique case-insensitive names, newest first). */
export function normalizeSavedThemes(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const name = typeof entry.name === "string" ? entry.name.trim() : "";
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push({ name, settings: normalizeThemeSettings(entry.settings) });
  }
  return out;
}

/** Save/overwrite a named preset (case-insensitive) and move it to the front. */
export function saveThemePreset(list, name, settings) {
  const clean = typeof name === "string" ? name.trim() : "";
  const current = normalizeSavedThemes(list);
  if (!clean) return current;
  const key = clean.toLowerCase();
  return [{ name: clean, settings: normalizeThemeSettings(settings) }, ...current.filter((p) => p.name.toLowerCase() !== key)];
}

export function removeThemePreset(list, name) {
  const key = typeof name === "string" ? name.trim().toLowerCase() : "";
  return normalizeSavedThemes(list).filter((p) => p.name.toLowerCase() !== key);
}
