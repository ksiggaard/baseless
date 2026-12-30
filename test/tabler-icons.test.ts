import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { TABLER_ICONS, MATERIAL_TO_TABLER, tablerIconName, isTablerIconName } from "../electron/renderer/tabler-icons.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const mediaBlocks = readFileSync(new URL("../electron/renderer/features/audio-video-blocks.ts", import.meta.url), "utf8");
const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const columnDialogs = readFileSync(new URL("../electron/renderer/features/column-dialogs.ts", import.meta.url), "utf8");
const topbarView = readFileSync(new URL("../electron/renderer/features/topbar-view.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../electron/renderer/index.html", import.meta.url), "utf8");
const credits = readFileSync(new URL("../electron/renderer/credits-data.js", import.meta.url), "utf8");
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const guidePages = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0064-tabler-icons.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("tabler icon catalog and legacy Material-name mapping resolve to valid Tabler icons", () => {
  assert.ok(Array.isArray(TABLER_ICONS));
  assert.ok(TABLER_ICONS.length > 5000, "full Tabler icon font catalog");
  assert.equal(new Set(TABLER_ICONS).size, TABLER_ICONS.length, "no duplicate icon names");
  assert.ok(TABLER_ICONS.every((n: string) => /^[a-z0-9-]+$/.test(n)), "kebab-case Tabler names");
  assert.ok(TABLER_ICONS.includes("home") && TABLER_ICONS.includes("player-play") && TABLER_ICONS.includes("layout-kanban"));
  assert.equal(isTablerIconName("player-play"), true);
  assert.equal(isTablerIconName("not-a-real-icon"), false);
  for (const [legacy, tabler] of Object.entries(MATERIAL_TO_TABLER)) {
    assert.ok(isTablerIconName(tabler), `${legacy} maps to valid Tabler icon ${tabler}`);
  }
  assert.equal(tablerIconName("table_chart"), "table");
  assert.equal(tablerIconName("view_kanban"), "layout-kanban");
  assert.equal(tablerIconName("play_arrow"), "player-play");
  assert.equal(tablerIconName("first_page"), "chevron-left-pipe");
  assert.equal(tablerIconName("format_color_text"), "text-color");
  assert.equal(tablerIconName("ink_highlighter"), "highlight");
  assert.equal(tablerIconName("crop_square"), "square");
  assert.equal(tablerIconName("home"), "home");
  assert.equal(tablerIconName("some_unknown_material_icon"), "help-circle");
  assert.equal(tablerIconName("material:person"), "user");
  assert.equal(tablerIconName("tabler:rocket"), "rocket");
  assert.equal(tablerIconName(""), "");
});

test("renderer uses Tabler webfont and renders every .mi icon through the Tabler mapper", () => {
  assert.match(pkg.dependencies["@tabler/icons-webfont"], /^\^?3\./);
  assert.equal(pkg.dependencies["material-symbols"], undefined, "Material Symbols dependency removed");
  assert.match(html, /@tabler\/icons-webfont\/dist\/tabler-icons[^"]*\.css/);
  assert.match(css, /tabler-icons/);
  assert.doesNotMatch(css, /Material Symbols Rounded/);
  assert.doesNotMatch(app, /import \{ MATERIAL_ICONS \}/);
  assert.match(app, /import \{ TABLER_ICONS, tablerIconName \}/);
  for (const token of ["decorateTablerIcon", "setTablerIcon", "node.classList.add(\"ti\",", "`ti-${"]) {
    assert.ok(app.includes(token), `app includes ${token}`);
  }
  assert.match(mediaBlocks, /setTablerIcon\(icon, playing \? "pause" : "play_arrow"\)/);
  assert.match(blockControls, /setTablerIcon\(toggleCodeBtn, hidden \? "code" : "code_off"\)/);
  assert.match(topbarView, /setTablerIcon\(mi, state\.windowMaximized \? "box-multiple" : "square"\)/);
  assert.match(app, /TABLER_ICONS/);
  assert.ok(((app + columnDialogs).match(/TABLER_ICONS/g) || []).length >= 4, "all icon pickers use Tabler icons");
  assert.doesNotMatch(app, /MATERIAL_ICONS/);
});

test("credits and guide describe Tabler icons instead of Material Symbols", () => {
  assert.match(credits, /Tabler Icons/);
  assert.match(credits, /@tabler\/icons-webfont/);
  assert.doesNotMatch(credits, /material-symbols/);
  assert.match(guidePages, /Tabler icon/i);
  assert.doesNotMatch(guidePages, /Material icon/i);
  assert.match(adr, /Tabler/);
  assert.match(adr, /MATERIAL_TO_TABLER/);
  assert.match(adrIndex, /0064-tabler-icons\.md/);
});
