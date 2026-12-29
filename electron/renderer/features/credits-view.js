// Credits view (reached quietly from Settings → About → Credits).
// Lists the third-party libraries and external services Baseless borrows,
// with licence, version and a link that opens in the system browser.
// Dependencies are injected so this DOM-building slice is testable with a
// stub element builder and has no hidden app-shell globals.
import { CREDITS_SECTIONS, CREDITS_ENTRY } from "../credits-data.js";

/** @typedef {import("../credits-data.js").CreditItem} CreditItem */

/**
 * @param {{
 *   el: (tag: string, attrs?: Record<string, any>, ...children: any[]) => any,
 *   brandSvg: () => any,
 *   openExternal?: (url: string) => void,
 *   onBack: () => void,
 * }} ctx
 */
export function renderCreditsView({ el, brandSvg, openExternal, onBack }) {
  /** @param {CreditItem} c */
  const item = (c) => el("li", { class: "credits-item" },
    el("div", { class: "credits-item-head" },
      el("span", { class: "credits-item-name" }, c.name),
      c.version ? el("span", { class: "credits-item-version" }, c.version) : null,
      el("span", { class: "credits-item-license" }, c.license),
      el("button", {
        class: "credits-item-link",
        title: c.url,
        onmousedown: (/** @type {{ preventDefault(): void; stopPropagation(): void }} */ e) => { e.preventDefault(); e.stopPropagation(); if (typeof openExternal === "function") openExternal(c.url); },
      }, "↗"),
    ),
    c.copyright ? el("div", { class: "credits-item-copy" }, c.copyright) : null,
    c.note ? el("div", { class: "credits-item-note" }, c.note) : null,
  );
  return el("main", { class: "main" },
    el("div", { class: "page-container narrow" },
      el("div", { class: "welcome" },
        el("div", { class: "welcome-head" },
          el("div", { class: "welcome-logo" }, brandSvg()),
          el("div", {},
            el("h1", { class: "welcome-title" }, CREDITS_ENTRY.label),
            el("p", { class: "welcome-sub" }, "Baseless is built on the work of others. Thank you to everyone who makes these projects available."),
          ),
        ),
        ...CREDITS_SECTIONS.map((sec) =>
          el("section", { class: "welcome-card" },
            el("h2", { class: "welcome-h2" }, sec.title),
            el("ul", { class: "credits-list" }, ...sec.items.map(item)),
          ),
        ),
        el("div", { class: "welcome-actions" },
          el("button", { class: "welcome-btn", onclick: () => onBack() }, "← Back to Settings"),
        ),
      ),
    ),
  );
}
