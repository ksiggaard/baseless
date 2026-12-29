// Themes: app color schemes, code syntax schemes, default highlight color,
// font families/sizes and named saved presets. Pure data + helpers (no DOM),
// consumed by app.js which writes themeCssVars() onto :root.

export const SYSTEM_THEME_ID = "system";

let systemThemeSchemes = null;
const themePaletteCache = new Map();

/** Register (or clear) the palette derived from the active Omarchy theme.
 *  Only exposed in the UI when Omarchy is actually present. */
export function setSystemThemeSchemes(schemes) {
  systemThemeSchemes = schemes && schemes.general && schemes.code ? schemes : null;
  themePaletteCache.clear();
}

export const GENERAL_SCHEMES = [
  {
    id: "baseless", name: "Baseless", dark: true,
    bg: "#12141a", panel: "#181b22", line: "#262a33", text: "#e6e8ee", muted: "#8b90a0",
    accent: "#6f8cff", chip: "#232838", hover: "#1f2430", selected: "#232a3d",
    topbar: "#1a1d24", panelAlt: "#171a21", lineStrong: "#39404f", input: "#1c2029",
    lineSoft: "#2c313c", bgDeep: "#14161c",
  },
  {
    id: "retro-82", name: "Retro 82", dark: true,
    bg: "#00172e", panel: "#0d2235", line: "#2c3a45", text: "#f6dcac", muted: "#57898a",
    accent: "#faa968", chip: "#8a674e", hover: "#091e32", selected: "#9e7353",
    topbar: "#081d32", panelAlt: "#001325", lineStrong: "#4a5254", input: "#0a1f33",
    lineSoft: "#1e2f3d", bgDeep: "#001224",
  },
  {
    id: "duskberth", name: "Duskberth", dark: true,
    bg: "#10161f", panel: "#151d28", line: "#353a40", text: "#e0ddd5", muted: "#8694a8",
    accent: "#e59557", chip: "#1f2b3c", hover: "#131a25", selected: "#433e41",
    topbar: "#131a24", panelAlt: "#0e131b", lineStrong: "#4e5256", input: "#141b26",
    lineSoft: "#292e35", bgDeep: "#0d131a",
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
  {
    id: "kanagawa-wave", name: "Kanagawa Wave", dark: true,
    bg: "#1f1f28", panel: "#181820", line: "#2a2a37", text: "#dcd7ba", muted: "#727169",
    accent: "#7e9cd8", chip: "#2a2a37", hover: "#252532", selected: "#363646",
    topbar: "#16161d", panelAlt: "#16161d", lineStrong: "#54546d", input: "#2a2a37",
    lineSoft: "#252532", bgDeep: "#16161d",
  },
  {
    id: "one-light", name: "One Light", dark: false,
    bg: "#fafafa", panel: "#f0f0f1", line: "#d0d0d3", text: "#383a42", muted: "#696c77",
    accent: "#4078f2", chip: "#e5e5e6", hover: "#e8e8ea", selected: "#d3e1f8",
    topbar: "#eaeaeb", panelAlt: "#f0f0f1", lineStrong: "#a0a0a5", input: "#ffffff",
    lineSoft: "#e0e0e2", bgDeep: "#e5e5e6",
  },
  {
    id: "rose-pine-dawn", name: "Rosé Pine Dawn", dark: false,
    bg: "#faf4ed", panel: "#fffaf3", line: "#dfdad9", text: "#575279", muted: "#9893a5",
    accent: "#907aa9", chip: "#f2e9e1", hover: "#f4ede8", selected: "#dfdad9",
    topbar: "#f2e9e1", panelAlt: "#f2e9e1", lineStrong: "#cecacd", input: "#fffaf3",
    lineSoft: "#e6dfd8", bgDeep: "#f2e9e1",
  },
  {
    id: "everforest-light", name: "Everforest Light", dark: false,
    bg: "#fdf6e3", panel: "#f3ead3", line: "#d8cbb3", text: "#5c6a72", muted: "#939f91",
    accent: "#8da101", chip: "#e6dcc6", hover: "#efe6cf", selected: "#d8e0c0",
    topbar: "#ede3c8", panelAlt: "#f3ead3", lineStrong: "#b5a98f", input: "#fffaf0",
    lineSoft: "#e6dcc6", bgDeep: "#ede3c8",
  },
  {
    id: "ayu-light", name: "Ayu Light", dark: false,
    bg: "#fafafa", panel: "#f3f4f5", line: "#d9dbdd", text: "#5c6166", muted: "#828c99",
    accent: "#fa8d3e", chip: "#e8e9ea", hover: "#eff0f1", selected: "#ffe4cc",
    topbar: "#e8e9ea", panelAlt: "#f3f4f5", lineStrong: "#b8bcbf", input: "#ffffff",
    lineSoft: "#e6e8e9", bgDeep: "#e8e9ea",
  },
  {
    id: "synthwave-84", name: "SynthWave '84", dark: true,
    bg: "#262335", panel: "#241b2f", line: "#34294f", text: "#f4eee4", muted: "#848bbd",
    accent: "#ff7edb", chip: "#34294f", hover: "#2b213c", selected: "#463465",
    topbar: "#1e1528", panelAlt: "#2a2139", lineStrong: "#495495", input: "#2a2139",
    lineSoft: "#2f2340", bgDeep: "#1a1324",
  },
  {
    id: "poimandres", name: "Poimandres", dark: true,
    bg: "#1b1e28", panel: "#1e222a", line: "#2d3343", text: "#e4f0fb", muted: "#767c88",
    accent: "#add7ff", chip: "#2a2f3a", hover: "#252a35", selected: "#2f3646",
    topbar: "#151821", panelAlt: "#232731", lineStrong: "#444b5e", input: "#232731",
    lineSoft: "#262b37", bgDeep: "#131620",
  },
  {
    id: "cobalt2", name: "Cobalt2", dark: true,
    bg: "#122738", panel: "#112635", line: "#27537a", text: "#e6f0f7", muted: "#7fb5d6",
    accent: "#ffc600", chip: "#173a52", hover: "#1c415c", selected: "#25516f",
    topbar: "#0d1f2d", panelAlt: "#1a3548", lineStrong: "#3a6f9e", input: "#173a52",
    lineSoft: "#1f4260", bgDeep: "#0b1c2a",
  },
  {
    id: "moonfly", name: "Moonfly", dark: true,
    bg: "#1c1c1c", panel: "#171717", line: "#2e2e2e", text: "#bdbdbd", muted: "#7c7c7c",
    accent: "#80a0ff", chip: "#2a2a2a", hover: "#252525", selected: "#333333",
    topbar: "#141414", panelAlt: "#222222", lineStrong: "#4a4a4a", input: "#222222",
    lineSoft: "#262626", bgDeep: "#121212",
  },
  {
    id: "andromeda", name: "Andromeda", dark: true,
    bg: "#23262e", panel: "#1f2229", line: "#343844", text: "#d5ced9", muted: "#7d8590",
    accent: "#c74ded", chip: "#2f333d", hover: "#2c303a", selected: "#3a3f4b",
    topbar: "#1a1d23", panelAlt: "#2a2e37", lineStrong: "#4e5464", input: "#2a2e37",
    lineSoft: "#2c303a", bgDeep: "#181a20",
  },
  {
    id: "palenightfall", name: "Palenightfall", dark: true,
    bg: "#1e2030", panel: "#1b1d2a", line: "#30344a", text: "#a6accd", muted: "#676e95",
    accent: "#82aaff", chip: "#2a2e42", hover: "#272b3d", selected: "#353b57",
    topbar: "#171925", panelAlt: "#232638", lineStrong: "#4a5070", input: "#232638",
    lineSoft: "#272b3d", bgDeep: "#151722",
  },
  {
    id: "vitesse-dark", name: "Vitesse Dark", dark: true,
    bg: "#121212", panel: "#1a1a1a", line: "#2a2a2a", text: "#dbd7ca", muted: "#8a867f",
    accent: "#4d9375", chip: "#262626", hover: "#212121", selected: "#303030",
    topbar: "#0f0f0f", panelAlt: "#1e1e1e", lineStrong: "#444444", input: "#1e1e1e",
    lineSoft: "#222222", bgDeep: "#0d0d0d",
  },
  {
    id: "light-owl", name: "Light Owl", dark: false,
    bg: "#fbfbfb", panel: "#f0f0f0", line: "#d6d6d6", text: "#403f53", muted: "#7a7a85",
    accent: "#2aa298", chip: "#e8e8e8", hover: "#ececec", selected: "#d6e9e7",
    topbar: "#e5e5e5", panelAlt: "#f0f0f0", lineStrong: "#b0b0b0", input: "#ffffff",
    lineSoft: "#e0e0e0", bgDeep: "#e5e5e5",
  },
  {
    id: "melange-light", name: "Melange Light", dark: false,
    bg: "#f4f2ed", panel: "#ebe8e0", line: "#d6d1c6", text: "#403d3a", muted: "#7d7872",
    accent: "#a6502a", chip: "#e3ded4", hover: "#e9e5dc", selected: "#ded6c8",
    topbar: "#e3dfd5", panelAlt: "#ebe8e0", lineStrong: "#b0a99b", input: "#faf8f3",
    lineSoft: "#e2ded4", bgDeep: "#dedad0",
  },
  {
    id: "papercolor-light", name: "PaperColor Light", dark: false,
    bg: "#eeeeee", panel: "#e4e4e4", line: "#c4c4c4", text: "#444444", muted: "#707070",
    accent: "#0087af", chip: "#d9d9d9", hover: "#dedede", selected: "#cfd8dc",
    topbar: "#d0d0d0", panelAlt: "#e4e4e4", lineStrong: "#9e9e9e", input: "#ffffff",
    lineSoft: "#d8d8d8", bgDeep: "#d8d8d8",
  },
  {
    id: "nord-light", name: "Nord Light", dark: false,
    bg: "#eceff4", panel: "#e5e9f0", line: "#c8d0dd", text: "#2e3440", muted: "#5e6a7e",
    accent: "#5e81ac", chip: "#d8dee9", hover: "#dfe5ee", selected: "#c8d8e8",
    topbar: "#d8dee9", panelAlt: "#e5e9f0", lineStrong: "#9aa7b8", input: "#f5f7fa",
    lineSoft: "#dce2ea", bgDeep: "#d8dee9",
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
    id: "retro-82", name: "Retro 82",
    bg: "#001327", gutter: "#000e1d", text: "#f6dcac", keyword: "#3f8f8a", string: "#028391",
    number: "#e97b3c", comment: "#57898a", func: "#faa968", type: "#e97b3c", tag: "#f85525",
    attr: "#e97b3c", params: "#f6dcac", operator: "#8cbfb8", meta: "#faa968", property: "#8cbfb8", deletion: "#f85525",
  },
  {
    id: "duskberth", name: "Duskberth",
    bg: "#0d121a", gutter: "#0a0e14", text: "#e0ddd5", keyword: "#cc799d", string: "#a6b186",
    number: "#e59557", comment: "#8694a8", func: "#6e95d1", type: "#e3b664", tag: "#e06658",
    attr: "#e59557", params: "#e0ddd5", operator: "#7eb9ca", meta: "#6e95d1", property: "#7eb9ca", deletion: "#e06658",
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
  {
    id: "kanagawa-wave", name: "Kanagawa Wave",
    bg: "#1f1f28", gutter: "#16161d", text: "#dcd7ba", keyword: "#957fb8", string: "#98bb6c",
    number: "#d27e99", comment: "#727169", func: "#7e9cd8", type: "#7aa89f", tag: "#e46876",
    attr: "#ffa066", params: "#dcd7ba", operator: "#c0a36e", meta: "#957fb8", property: "#7fb4ca", deletion: "#e82424",
  },
  {
    id: "one-light", name: "One Light",
    bg: "#fafafa", gutter: "#f0f0f1", text: "#383a42", keyword: "#a626a4", string: "#50a14f",
    number: "#986801", comment: "#a0a1a7", func: "#4078f2", type: "#c18401", tag: "#e45649",
    attr: "#986801", params: "#383a42", operator: "#0184bc", meta: "#4078f2", property: "#e45649", deletion: "#ca1243",
  },
  {
    id: "rose-pine-dawn", name: "Rosé Pine Dawn",
    bg: "#faf4ed", gutter: "#f2e9e1", text: "#575279", keyword: "#286983", string: "#ea9d34",
    number: "#d7827e", comment: "#9893a5", func: "#907aa9", type: "#d7827e", tag: "#b4637a",
    attr: "#ea9d34", params: "#575279", operator: "#56949f", meta: "#907aa9", property: "#286983", deletion: "#b4637a",
  },
  {
    id: "everforest-light", name: "Everforest Light",
    bg: "#f3ead3", gutter: "#ede3c8", text: "#5c6a72", keyword: "#df69ba", string: "#8da101",
    number: "#f57d26", comment: "#939f91", func: "#3a94c5", type: "#dfa000", tag: "#e66868",
    attr: "#f57d26", params: "#5c6a72", operator: "#35a77c", meta: "#df69ba", property: "#35a77c", deletion: "#f85552",
  },
  {
    id: "ayu-light", name: "Ayu Light",
    bg: "#fafafa", gutter: "#f3f4f5", text: "#5c6166", keyword: "#fa8d3e", string: "#86b300",
    number: "#ff9940", comment: "#abb0b6", func: "#f2ae49", type: "#399ee6", tag: "#ed9366",
    attr: "#ff9940", params: "#5c6166", operator: "#ed9366", meta: "#fa8d3e", property: "#399ee6", deletion: "#f07171",
  },
  {
    id: "synthwave-84", name: "SynthWave '84",
    bg: "#262335", gutter: "#1e1528", text: "#f4eee4", keyword: "#fede5d", string: "#ff8b39",
    number: "#f97e72", comment: "#848bbd", func: "#36f9f6", type: "#ff7edb", tag: "#ff7edb",
    attr: "#fede5d", params: "#f4eee4", operator: "#ff7edb", meta: "#36f9f6", property: "#72f1b8", deletion: "#fe4450",
  },
  {
    id: "poimandres", name: "Poimandres",
    bg: "#1b1e28", gutter: "#151821", text: "#e4f0fb", keyword: "#89ddff", string: "#5de4c7",
    number: "#e0af68", comment: "#767c88", func: "#add7ff", type: "#d0679d", tag: "#add7ff",
    attr: "#e4f0fb", params: "#e4f0fb", operator: "#91b4d5", meta: "#89ddff", property: "#5de4c7", deletion: "#d0679d",
  },
  {
    id: "cobalt2", name: "Cobalt2",
    bg: "#122738", gutter: "#0d1f2d", text: "#e1efff", keyword: "#ff9d00", string: "#3ad900",
    number: "#ff628c", comment: "#0088ff", func: "#ffc600", type: "#80fcff", tag: "#9effff",
    attr: "#ffc600", params: "#e1efff", operator: "#ff9d00", meta: "#ff628c", property: "#80fcff", deletion: "#ff628c",
  },
  {
    id: "moonfly", name: "Moonfly",
    bg: "#1c1c1c", gutter: "#141414", text: "#bdbdbd", keyword: "#cf87e8", string: "#8cc85f",
    number: "#f09479", comment: "#7c7c7c", func: "#80a0ff", type: "#79dac8", tag: "#ff5454",
    attr: "#e3c78a", params: "#bdbdbd", operator: "#79dac8", meta: "#cf87e8", property: "#80a0ff", deletion: "#ff5454",
  },
  {
    id: "andromeda", name: "Andromeda",
    bg: "#23262e", gutter: "#1a1d23", text: "#d5ced9", keyword: "#c74ded", string: "#96e072",
    number: "#f92672", comment: "#7d8590", func: "#ffe66d", type: "#00e8c6", tag: "#f92672",
    attr: "#ffe66d", params: "#d5ced9", operator: "#00e8c6", meta: "#c74ded", property: "#00e8c6", deletion: "#f92672",
  },
  {
    id: "palenightfall", name: "Palenightfall",
    bg: "#1e2030", gutter: "#171925", text: "#a6accd", keyword: "#c792ea", string: "#c3e88d",
    number: "#f78c6c", comment: "#676e95", func: "#82aaff", type: "#ffcb6b", tag: "#f07178",
    attr: "#ffcb6b", params: "#a6accd", operator: "#89ddff", meta: "#82aaff", property: "#80cbc4", deletion: "#f07178",
  },
  {
    id: "vitesse-dark", name: "Vitesse Dark",
    bg: "#121212", gutter: "#0f0f0f", text: "#dbd7ca", keyword: "#4d9375", string: "#c98a7d",
    number: "#b392f0", comment: "#758575", func: "#80a665", type: "#5da994", tag: "#cb7676",
    attr: "#bd976a", params: "#dbd7ca", operator: "#cb7676", meta: "#4d9375", property: "#5da994", deletion: "#cb7676",
  },
  {
    id: "light-owl", name: "Light Owl",
    bg: "#fbfbfb", gutter: "#f0f0f0", text: "#403f53", keyword: "#0c969b", string: "#2aa298",
    number: "#f76e6e", comment: "#989fb1", func: "#4876d6", type: "#4876d6", tag: "#d65952",
    attr: "#c96765", params: "#403f53", operator: "#2aa298", meta: "#0c969b", property: "#4876d6", deletion: "#f76e6e",
  },
  {
    id: "melange-light", name: "Melange Light",
    bg: "#f1ede5", gutter: "#e3dfd5", text: "#403d3a", keyword: "#8f5fa8", string: "#5f8a4f",
    number: "#a65a2e", comment: "#8a847c", func: "#3f7f9f", type: "#8f6d1f", tag: "#b34d4d",
    attr: "#a65a2e", params: "#403d3a", operator: "#8f5fa8", meta: "#3f7f9f", property: "#3f7f9f", deletion: "#b34d4d",
  },
  {
    id: "papercolor-light", name: "PaperColor Light",
    bg: "#eeeeee", gutter: "#e4e4e4", text: "#444444", keyword: "#af0000", string: "#008700",
    number: "#d75f00", comment: "#878787", func: "#0087af", type: "#5f8700", tag: "#0087af",
    attr: "#d75f00", params: "#444444", operator: "#5f8700", meta: "#0087af", property: "#005f87", deletion: "#af0000",
  },
  {
    id: "nord-light", name: "Nord Light",
    bg: "#eceff4", gutter: "#e5e9f0", text: "#2e3440", keyword: "#5e81ac", string: "#5f8a4f",
    number: "#8f5f96", comment: "#7b88a1", func: "#3b7f8f", type: "#4f8f8f", tag: "#bf616a",
    attr: "#b06a4a", params: "#2e3440", operator: "#5e81ac", meta: "#5e81ac", property: "#4f8f8f", deletion: "#bf616a",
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

export const HIGHLIGHT_PALETTE_IDS = ["default", "theme", "colorblind"];

export const THEME_HIGHLIGHT_COLORS = HIGHLIGHT_PALETTES.default;

// ---- Color-science theme-based highlight palette (OKLCH) -------------------
function srgbChannelToLinear(v) {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
function linearChannelToSrgb(v) {
  const c = Math.max(0, Math.min(1, v));
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}
function hexToOklch(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return { L: 0.7, C: 0.1, h: 250 };
  const r = srgbChannelToLinear(rgb[0]);
  const g = srgbChannelToLinear(rgb[1]);
  const b = srgbChannelToLinear(rgb[2]);
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  const l_ = Math.cbrt(l), m_ = Math.cbrt(m), s_ = Math.cbrt(s);
  const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;
  return { L, C: Math.hypot(a, bb), h: (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360 };
}
function oklchToLinearRgb(L, C, h) {
  const rad = h * Math.PI / 180;
  const a = C * Math.cos(rad);
  const b = C * Math.sin(rad);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}
function inLinearGamut(rgb) {
  return rgb.every((v) => v >= -0.0001 && v <= 1.0001);
}
function gamutMappedLinear(L, C, h) {
  const direct = oklchToLinearRgb(L, C, h);
  if (inLinearGamut(direct)) return direct.map((v) => Math.max(0, Math.min(1, v)));
  let lo = 0, hi = C;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (inLinearGamut(oklchToLinearRgb(L, mid, h))) lo = mid;
    else hi = mid;
  }
  return oklchToLinearRgb(L, lo, h).map((v) => Math.max(0, Math.min(1, v)));
}
function linearLuminance(rgb) {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function linearRgbToHex(rgb) {
  const c = (v) => Math.round(linearChannelToSrgb(v) * 255);
  return rgbToHex(c(rgb[0]), c(rgb[1]), c(rgb[2]));
}
function oklchAtLuminance(hue, chroma, targetY) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    const y = linearLuminance(gamutMappedLinear(mid, chroma, hue));
    if (y < targetY) lo = mid;
    else hi = mid;
  }
  return linearRgbToHex(gamutMappedLinear((lo + hi) / 2, chroma, hue));
}
function blendHue(from, to, amount) {
  const delta = ((to - from + 540) % 360) - 180;
  return (from + delta * amount + 360) % 360;
}


/** Derive ten highlight colors for a theme in OKLCH: keep the familiar ten
 *  hue identities, pull hues slightly toward the theme accent, adapt chroma to
 *  the accent, and solve lightness to a relative luminance that keeps text on
 *  highlights readable while staying distinct from the theme background. */
export function themeHighlightPalette(generalId) {
  const scheme = generalScheme(generalId);
  const cacheKey = `${scheme.id}|${scheme.accent}|${scheme.dark ? "dark" : "light"}`;
  if (themePaletteCache.has(cacheKey)) return themePaletteCache.get(cacheKey);
  const accent = hexToOklch(scheme.accent);
  const targetY = scheme.dark ? 0.50 : 0.27;
  const chromaScale = 0.88 + Math.min(0.32, Math.max(0, (accent.C - 0.06) * 2));
  const palette = DEFAULT_HIGHLIGHT_COLORS.map((entry) => {
    const base = hexToOklch(entry.hex);
    let hue = blendHue(base.h, accent.h, entry.id === "gray" ? 0.35 : 0.22);
    let chroma = base.C * chromaScale;
    if (entry.id === "gray") chroma = Math.max(0.008, base.C * 0.45);
    else if (entry.id === "brown") chroma = base.C * 0.85 * chromaScale;
    chroma = Math.min(chroma, 0.16);
    return { ...entry, hex: oklchAtLuminance(hue, chroma, targetY) };
  });
  themePaletteCache.set(cacheKey, palette);
  return palette;
}

/** Active highlight palette for a theme (resolves `theme` from the general scheme). */
export function highlightPaletteFor(rawTheme, fontOptions = null) {
  const s = normalizeThemeSettings(rawTheme, fontOptions);
  if (s.highlightPalette === "theme") return themeHighlightPalette(s.general);
  return HIGHLIGHT_PALETTES[s.highlightPalette] || THEME_HIGHLIGHT_COLORS;
}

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
  generalRandom: "",
  code: "same",
  drawingTheme: "same",
  graphTheme: "same",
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

const GENERAL_IDS = GENERAL_SCHEMES.map((s) => s.id);
const CODE_IDS = CODE_SCHEMES.map((s) => s.id);
const RANDOM_MODES = ["all", "light", "dark"];

function pickSlotScheme(value, ids, fallback = "same") {
  if (value === "same") return value;
  return ids.includes(value) ? value : fallback;
}

export function normalizeThemeSettings(raw, fontOptions = null) {
  const r = raw && typeof raw === "object" ? raw : {};
  const fonts = fontOptions || FONT_OPTIONS;
  const allowUnknownSystem = !fontOptions;
  return {
    general: r.general === SYSTEM_THEME_ID ? SYSTEM_THEME_ID : pickId(GENERAL_SCHEMES, r.general, DEFAULT_THEME_SETTINGS.general),
    generalRandom: RANDOM_MODES.includes(r.generalRandom) ? r.generalRandom : "",
    code: pickSlotScheme(r.code, CODE_IDS, DEFAULT_THEME_SETTINGS.code),
    drawingTheme: pickSlotScheme(r.drawingTheme, GENERAL_IDS, DEFAULT_THEME_SETTINGS.drawingTheme),
    graphTheme: pickSlotScheme(r.graphTheme, GENERAL_IDS, DEFAULT_THEME_SETTINGS.graphTheme),
    highlightColor: pickId(THEME_HIGHLIGHT_COLORS, r.highlightColor, DEFAULT_THEME_SETTINGS.highlightColor),
    highlightPalette: HIGHLIGHT_PALETTE_IDS.includes(r.highlightPalette) ? r.highlightPalette : DEFAULT_THEME_SETTINGS.highlightPalette,
    monoFont: pickFontId(fonts.mono, r.monoFont, DEFAULT_THEME_SETTINGS.monoFont, allowUnknownSystem),
    monoSize: clampSize(r.monoSize, DEFAULT_THEME_SETTINGS.monoSize),
    serifFont: pickFontId(fonts.serif, r.serifFont, DEFAULT_THEME_SETTINGS.serifFont, allowUnknownSystem),
    serifSize: clampSize(r.serifSize, DEFAULT_THEME_SETTINGS.serifSize),
    sansFont: pickFontId(fonts.sans, r.sansFont, DEFAULT_THEME_SETTINGS.sansFont, allowUnknownSystem),
    sansSize: clampSize(r.sansSize, DEFAULT_THEME_SETTINGS.sansSize),
    contrast: clampContrast(r.contrast, DEFAULT_THEME_SETTINGS.contrast),
  };
}

/** Roll a stored random main-theme choice for this app start. */
export function resolveRandomTheme(rawTheme, random = Math.random) {
  const s = normalizeThemeSettings(rawTheme);
  if (!s.generalRandom) return s;
  const pool = s.generalRandom === "dark"
    ? GENERAL_SCHEMES.filter((x) => x.dark)
    : s.generalRandom === "light"
      ? GENERAL_SCHEMES.filter((x) => !x.dark)
      : GENERAL_SCHEMES;
  if (!pool.length) return s;
  const r = Number(random());
  const idx = Math.max(0, Math.min(pool.length - 1, Math.floor((Number.isFinite(r) ? r : 0) * pool.length)));
  return { ...s, general: pool[idx].id };
}

/** Theme settings for a separate slot (drawings/graphs) with "same" following main. */
export function themeForSlot(rawTheme, slot, fontOptions = null) {
  const s = normalizeThemeSettings(rawTheme, fontOptions);
  let general = s.general;
  if (slot === "drawing" && s.drawingTheme !== "same") general = s.drawingTheme;
  else if (slot === "graph" && s.graphTheme !== "same") general = s.graphTheme;
  return { ...s, general };
}

export function generalScheme(id) {
  if (id === SYSTEM_THEME_ID && systemThemeSchemes) return systemThemeSchemes.general;
  return GENERAL_SCHEMES.find((s) => s.id === id) || GENERAL_SCHEMES[0];
}
export function codeScheme(id) {
  if (id === SYSTEM_THEME_ID && systemThemeSchemes) return systemThemeSchemes.code;
  return CODE_SCHEMES.find((s) => s.id === id) || CODE_SCHEMES[0];
}

function fontStack(kind, id, options = FONT_OPTIONS) {
  const opts = (options && options[kind]) || FONT_OPTIONS[kind] || [];
  return (opts.find((f) => f.id === id) || opts[0] || FONT_OPTIONS[kind][0]).stack;
}

/** Resolve a slideshow's optional locked general color theme. An empty lock
 *  follows the active app theme; a lock that is unknown or unavailable (for
 *  example System on a non-Omarchy machine) safely falls back to the active
 *  theme instead of changing the deck to an arbitrary palette. */
export function resolveSlideshowTheme(lockId, rawTheme, fontOptions = FONT_OPTIONS) {
  const active = normalizeThemeSettings(rawTheme, fontOptions);
  const requested = typeof lockId === "string" ? lockId.trim() : "";
  const available = (id) => id === SYSTEM_THEME_ID
    ? !!systemThemeSchemes
    : GENERAL_SCHEMES.some((s) => s.id === id);
  const locked = !!requested && available(requested);
  const general = locked ? requested : active.general;
  const settings = normalizeThemeSettings({ ...active, general, generalRandom: "" }, fontOptions);
  return {
    requested,
    locked,
    fallback: !!requested && !locked,
    id: general,
    scheme: generalScheme(general),
    settings,
    vars: themeCssVars(settings, fontOptions),
  };
}

/** CSS custom properties implementing a theme: general colors, code panel +
 *  syntax tokens, default highlight background and the three font families/sizes. */
export function themeCssVars(raw, fontOptions = FONT_OPTIONS) {
  const s = normalizeThemeSettings(raw, fontOptions);
  const baseG = generalScheme(s.general);
  const g = contrastGeneral(baseG, s.contrast);
  const c = contrastCode(codeScheme(s.code === "same" ? s.general : s.code), s.contrast, baseG.dark);
  const palette = highlightPaletteFor(s, fontOptions);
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
