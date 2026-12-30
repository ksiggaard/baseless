import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const formatBar = readFileSync(new URL("../electron/renderer/features/format-bar.ts", import.meta.url), "utf8");
const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");

test("selection hot paths bail out cheaply when collapsed or AI is off", () => {
  const track = /function trackAiTextSelection\(\) \{[\s\S]*?\n  \}/.exec(aiPanel)?.[0] ?? "";
  assert.ok(track, "found trackAiTextSelection");
  assert.match(track, /!state\.ai\.prefs\.enabled/, "AI selection tracking does no work while the assistant is off");
  const handler = /document\.addEventListener\("selectionchange", \(\) => \{[\s\S]*?\n  \}\);\s*/.exec(formatBar)?.[0] ?? "";
  assert.ok(handler, "found format-bar selectionchange handler");
  assert.match(handler, /sel\.isCollapsed[\s\S]{0,160}if \(fmtBar\) hideFormatBar\(\)/, "collapsed selections skip format-bar DOM work unless it is open");
});

test("full-screen overlays avoid backdrop blur on the software-rendered path", () => {
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  for (const sel of [".fuzzy-overlay", ".super-overlay", ".confirm-overlay", ".annotate-overlay"]) {
    const esc = sel.replace(".", "\\.");
    const rule = new RegExp(`${esc}\\s*\\{[^}]*\\}`).exec(css)?.[0] ?? "";
    assert.ok(rule, `found CSS rule for ${sel}`);
    assert.doesNotMatch(rule, /backdrop-filter/, `${sel} should not blur the whole viewport in software rendering`);
  }
});
