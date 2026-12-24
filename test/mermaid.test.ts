import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  MERMAID_LANG, isMermaidLang, mermaidThemeVariables, mermaidErrorText, MERMAID_TEMPLATE,
} from "../electron/renderer/mermaid-block.js";
import { themeCssVars } from "../electron/renderer/themes.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = readFileSync(join(root, "electron/renderer/app.js"), "utf8");
const css = readFileSync(join(root, "electron/renderer/styles.css"), "utf8");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const credits = readFileSync(join(root, "electron/renderer/credits-data.js"), "utf8");
const creditsMd = readFileSync(join(root, "CREDITS.md"), "utf8");
const guidePages = readFileSync(join(root, "docs/guide/docs/02-pages.md"), "utf8");
const guideCommands = readFileSync(join(root, "docs/guide/docs/07-commands.md"), "utf8");
const adrIndex = readFileSync(join(root, "docs/adr/README.md"), "utf8");

test("mermaid block helpers identify the language, theme and friendly errors", () => {
  assert.equal(MERMAID_LANG, "mermaid");
  assert.equal(isMermaidLang("mermaid"), true);
  assert.equal(isMermaidLang("Mermaid"), true);
  assert.equal(isMermaidLang("shell"), false);
  assert.equal(isMermaidLang(""), false);
  const lightSettings = { general: "solarized-light", highlightColor: "green", highlightPalette: "colorblind", contrast: 100 };
  const lightCss = themeCssVars(lightSettings);
  const lightVars = mermaidThemeVariables(lightSettings);
  assert.equal(lightVars.darkMode, false);
  assert.equal(lightVars.background, lightCss["--bg"]);
  assert.equal(lightVars.primaryColor, "#009e73", "uses the selected color-blind highlight color");
  assert.equal(lightVars.mainBkg, "#009e73");
  assert.equal(lightVars.textColor, lightCss["--text"]);
  assert.equal(lightVars.primaryTextColor, lightCss["--text"]);
  assert.equal(lightVars.primaryBorderColor, lightVars.nodeTextColor);
  assert.equal(lightVars.clusterBkg, lightCss["--panel-alt"]);
  assert.equal(lightVars.clusterBorder, lightCss["--text"]);
  assert.equal(lightVars.titleColor, lightCss["--text"], "cluster/section titles use readable theme text");
  assert.equal(lightVars.cScale.length, 10);
  assert.ok(lightVars.cScale.every((c: string) => c !== lightVars.primaryColor), "cluster palette uses theme-tinted highlight surfaces");
  assert.equal(lightVars.edgeLabelBackground, lightCss["--panel"]);
  assert.equal(lightVars.lineColor, lightCss["--text"], "dark ink gives readable lines on light themes");
  assert.equal(lightVars.actorTextColor, lightVars.nodeTextColor);
  assert.equal(lightVars.classText, lightVars.nodeTextColor);
  assert.equal(lightVars.signalColor, lightVars.lineColor);
  assert.equal(lightVars.pieSectionTextColor, "#111111");
  assert.equal(lightVars.taskTextColor, lightVars.nodeTextColor);
  assert.equal(lightVars.seriesColorArray.length, 10);
  assert.equal(lightVars.seriesColorArray[0], "#009e73", "charts start with the selected highlight color");
  assert.ok(lightVars.seriesColorArray.includes("#f0e442"));
  assert.deepEqual(lightVars.plotColorArray, lightVars.seriesColorArray);
  assert.equal(lightVars.pie1, "#009e73", "pie slices use the rotated highlight palette");
  const darkVars = mermaidThemeVariables({ general: "baseless", highlightColor: "yellow", highlightPalette: "default", contrast: 100 });
  assert.equal(darkVars.darkMode, true);
  assert.equal(darkVars.background, "#12141a");
  assert.equal(darkVars.primaryColor, "#ffe57a");
  assert.equal(darkVars.nodeTextColor, "#111111", "dark ink on bright highlight nodes");
  assert.equal(darkVars.lineColor, "#8b90a0", "muted theme ink is readable on dark backgrounds");
  assert.equal(darkVars.primaryBorderColor, darkVars.nodeTextColor);
  assert.match(mermaidErrorText(new Error("Parse error on line 2")), /Parse error on line 2/);
  assert.doesNotMatch(mermaidErrorText(new Error("bad\n    at foo (x.js:1:2)")), /at foo/);
  assert.match(mermaidErrorText(""), /diagram/i);
  assert.match(MERMAID_TEMPLATE, /graph (TD|LR|TB)/);
});

test("Mermaid is bundled locally and added to language picker and slash menu", () => {
  assert.ok(pkg.dependencies.mermaid, "mermaid is an npm dependency");
  assert.ok(pkg.scripts["build:mermaid"], "has a build:mermaid bundle script");
  const entry = join(root, "electron/renderer/mermaid-entry.js");
  const bundle = join(root, "electron/renderer/mermaid.bundle.js");
  assert.ok(existsSync(entry), "mermaid-entry.js exists");
  assert.ok(existsSync(bundle), "mermaid.bundle.js is committed");
  assert.ok(statSync(bundle).size > 100_000, "mermaid bundle is not an empty placeholder");
  assert.match(app, /from "\.\/mermaid-block\.js"/);
  assert.match(app, /import\("\.\/mermaid\.bundle\.js"\)/);
  assert.match(app, /\["mermaid", "Mermaid"\]/);
  assert.match(app, /type: "__mermaid"/);
  assert.match(app, /MERMAID_TEMPLATE/);
});

test("code blocks render a sanitized Mermaid preview, live update and friendly errors", () => {
  const render = /function renderCodeBlock\(block, uid, blocks\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(render, "found renderCodeBlock");
  assert.match(render, /isMermaidLang\(lang\)/);
  assert.match(render, /mermaid-preview/);
  assert.match(render, /scheduleMermaidRender/);
  assert.match(render, /updateCodeHighlight\(codeBlockEl, newText, block\.lang\)[\s\S]{0,180}mermaid/i);
  assert.match(app, /function scheduleMermaidRender\(/);
  assert.match(app, /function renderMermaidPreview\(/);
  assert.match(app, /securityLevel:\s*"strict"/);
  assert.match(app, /mermaid\.parse\(/);
  assert.match(app, /mermaid\.render\(/);
  assert.match(app, /suppressErrorRendering:\s*true/);
  assert.match(app, /mermaid-error/);
  assert.match(app, /mermaidThemeVariables\(/);
  assert.match(app, /theme:\s*"base"/);
  assert.match(app, /themeVariables:\s*mermaidThemeVariables\(themeForSlot\(state\.theme, "graph"\), state\.fontOptions\)/);
  assert.match(app, /host\.__mermaidText\s*=\s*text/);
  const applyTheme = /function applyTheme\(\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(applyTheme, /\.mermaid-preview/);
  assert.match(applyTheme, /scheduleMermaidRender/);
  // Revision history previews support Mermaid code blocks too.
  const rev = /function renderRevisionDocument\(sel, rev\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(rev, /isMermaidLang\(b\.lang\)/);
  for (const sel of [".mermaid-preview", ".mermaid-diagram", ".mermaid-error", ".mermaid-loading"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(css, /\.code-block\.is-mermaid/);
  assert.match(css, /\.mermaid-diagram \.edgeTerminals\s*\{\s*fill:\s*var\(--text\)/);
});

test("guide, credits and ADR document Mermaid support and the bundled dependency", () => {
  assert.match(guidePages, /Mermaid/);
  assert.match(guidePages, /```mermaid|Mermaid diagram/);
  assert.match(guidePages, /security|untrusted|click/i);
  assert.match(guidePages, /Diagram colours\s+follow the active theme/i);
  assert.match(guideCommands, /mermaid/i);
  assert.match(credits, /mermaid/i);
  assert.match(creditsMd, /mermaid/i);
  assert.match(adrIndex, /Mermaid/i);
});
