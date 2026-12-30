import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { propertyLinkHref } from "../electron/renderer/properties-model.js";
import { readRendererSource } from "./renderer-source.ts";

test("propertyLinkHref builds safe clickable targets for URLs, emails and phones", () => {
  assert.deepEqual(propertyLinkHref("url", "https://example.com/docs"), {
    href: "https://example.com/docs", text: "example.com/docs",
  });
  assert.deepEqual(propertyLinkHref("url", "example.com/docs"), {
    href: "https://example.com/docs", text: "example.com/docs",
  });
  assert.deepEqual(propertyLinkHref("email", "ada@example.com"), {
    href: "mailto:ada@example.com", text: "ada@example.com",
  });
  assert.deepEqual(propertyLinkHref("phone", "+45 30 12 34 56"), {
    href: "tel:+4530123456", text: "+45 30 12 34 56",
  });
  assert.deepEqual(propertyLinkHref("email", ""), { href: "", text: "" });
  assert.deepEqual(propertyLinkHref("phone", null), { href: "", text: "" });
  assert.deepEqual(propertyLinkHref("text", "hello"), { href: "", text: "hello" });
});

test("row pages render contact links with mailto/tel support", () => {
  const app = readRendererSource();
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  assert.ok(app.includes("propertyLinkHref"), "app uses the link helper");
  const linkHandler = main.slice(main.indexOf('ipcMain.handle("links:open"'));
  assert.match(linkHandler, /mailto:/, "main allows mailto links");
  assert.match(linkHandler, /tel:/, "main allows tel links");
  assert.match(guide, /mailto|mail app|email/i);
  assert.match(guide, /phone/i);
  assert.match(guide, /Date range/);
  assert.match(guide, /Place/);
});
