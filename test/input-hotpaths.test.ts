import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");

test("selection hot paths bail out cheaply when collapsed or AI is off", () => {
  const track = /function trackAiTextSelection\(\) \{[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(track, "found trackAiTextSelection");
  assert.match(track, /!state\.ai\.prefs\.enabled/, "AI selection tracking does no work while the assistant is off");
  const handler = /document\.addEventListener\("selectionchange", \(\) => \{[\s\S]*?\n\}\);/.exec(app)?.[0] ?? "";
  assert.ok(handler, "found format-bar selectionchange handler");
  assert.match(handler, /sel\.isCollapsed[\s\S]{0,160}if \(fmtBar\) hideFormatBar\(\)/, "collapsed selections skip format-bar DOM work unless it is open");
});
