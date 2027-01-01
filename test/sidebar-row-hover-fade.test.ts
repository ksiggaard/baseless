import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

const css = readCssSource();

test("sidebar row hover background fades out under the hover actions instead of sitting behind the title", () => {
  // The row itself no longer paints a solid hover fill (that box ran straight
  // under the "+" / "⋮" actions, making them unreadable over a long title).
  const row = /\.sidebar-row\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(row, /isolation:\s*isolate/);
  assert.doesNotMatch(css, /(?<![-\w.#])\.sidebar-row:hover\s*\{\s*background:/, "row hover fill moved to ::after");

  // A pseudo-element paints a gradient: solid under the icon, fading to the
  // panel colour at the right edge (opaque end so it hides the text beneath).
  const fill = /\.sidebar-row::after\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(fill, /content:\s*""/);
  assert.match(fill, /position:\s*absolute/);
  assert.match(fill, /pointer-events:\s*none/);
  assert.match(fill, /border-radius:\s*6px/);
  assert.match(fill, /opacity:\s*0/);
  assert.match(fill, /linear-gradient\(to right,\s*var\(--hover\)[^;]*var\(--panel\)[^;]*\)/);
  assert.match(css, /\.sidebar-row:hover::after,\s*\.sidebar-row:focus-within::after\s*\{[^}]*opacity:\s*1/);
  const activeFill = /\.sidebar-row\.active::after\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(activeFill, /linear-gradient\(to right,\s*var\(--selected\)[^;]*var\(--panel\)[^;]*\)/);

  // The fade paints above the text (.item) and below the action buttons.
  const item = /(?<![-\w.#])\.item\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(item, /position:\s*relative/);
  assert.match(item, /z-index:\s*1/);
  const actions = /(?<![-\w.#])\.sidebar-actions\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(actions, /z-index:\s*2/);
});
