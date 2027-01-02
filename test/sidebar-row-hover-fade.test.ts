import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

const css = readCssSource();

test("sidebar row keeps its fill across the whole row; a gradient scrim under the hover actions fades to transparent", () => {
  // The row fill itself stays uniform: hover/active paint the whole row with
  // the hover/active colour (no fade to the panel colour inside the row fill).
  const row = /\.sidebar-row\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(row, /isolation:\s*isolate/);
  assert.match(css, /(?<![-\w.#])\.sidebar-row:hover\s*\{\s*background:\s*var\(--hover\)/);
  assert.match(css, /\.sidebar-row\.active\s*\{\s*background:\s*var\(--selected\)/);
  assert.doesNotMatch(css, /var\(--panel\)\s*calc\(100% -/, "row fill no longer fades to the panel colour");

  // A separate scrim sits behind the "+" / "⋮" actions, above the title:
  // transparent on the left, the sidebar hover colour at full opacity on the
  // right (so the text behind the buttons is hidden), fading linearly between.
  const scrim = /\.sidebar-actions::before\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(scrim, /content:\s*""/);
  assert.match(scrim, /position:\s*absolute/);
  assert.match(scrim, /pointer-events:\s*none/);
  assert.match(scrim, /linear-gradient\(to right,\s*transparent[^;]*100%\)/);
  assert.match(scrim, /color-mix\(in srgb,\s*var\(--hover\)\s*100%,\s*transparent\)/);
  assert.doesNotMatch(scrim, /var\(--panel\)/);

  // The scrim paints above the text (.item) and below the action buttons.
  const item = /(?<![-\w.#])\.item\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(item, /position:\s*relative/);
  assert.match(item, /z-index:\s*1/);
  const actions = /(?<![-\w.#])\.sidebar-actions\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(actions, /z-index:\s*2/);
  const ctl = /(?<![-\w.#])\.sidebar-ctl\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(ctl, /position:\s*relative/);
  assert.match(ctl, /z-index:\s*1/);
  // The action hover chip is the scrim colour, so hovering a button does not
  // flash a different patch inside the fade.
  const ctlHover = /(?<![-\w.#])\.sidebar-ctl:hover\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(ctlHover, /var\(--hover\)/);
});
