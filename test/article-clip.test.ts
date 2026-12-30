import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { normalizeArticleUrl, articleNeedsClarification, articleTitle, articleMarkdown } from "../electron/article-clip.js";
import { readRendererSource } from "./renderer-source.ts";

test("article URL normalization accepts http(s), adds https, rejects other schemes", () => {
  assert.equal(normalizeArticleUrl(" example.com/post "), "https://example.com/post");
  assert.equal(normalizeArticleUrl("http://example.com/a?b=1"), "http://example.com/a?b=1");
  assert.equal(normalizeArticleUrl("https://example.com/a"), "https://example.com/a");
  assert.equal(normalizeArticleUrl("javascript:alert(1)"), null);
  assert.equal(normalizeArticleUrl("file:///etc/passwd"), null);
  assert.equal(normalizeArticleUrl(""), null);
});

test("article clarity check asks for help on empty, short or generic pages", () => {
  assert.equal(articleNeedsClarification(null), true);
  assert.equal(articleNeedsClarification({ title: "Article", content: "" }), true);
  assert.equal(articleNeedsClarification({ title: "Article", content: "Too short." }), true);
  assert.equal(articleNeedsClarification({ title: "Article", content: "Please enable JavaScript to view this page. ".repeat(20) }), true);
  const long = "This is a complete article paragraph with plenty of useful words and context for the reader. ".repeat(8);
  assert.equal(articleNeedsClarification({ title: "A real article", url: "https://example.com", content: long }), false);
});

test("article title falls back to the hostname and markdown includes images and source", () => {
  assert.equal(articleTitle({ title: "  My Article  ", url: "https://example.com/a" }), "My Article");
  assert.equal(articleTitle({ title: "", url: "https://www.example.com/a" }), "example.com");
  assert.equal(articleTitle({}), "Web article");
  const md = articleMarkdown({
    url: "https://example.com/post",
    title: "Post",
    content: "Hello article.",
    images: [
      { url: "https://example.com/one.jpg", alt: "One [pic]" },
      { url: "https://example.com/one.jpg", alt: "duplicate" },
      { url: "data:image/png;base64,xxx", alt: "ignored" },
      { url: "https://example.com/two.png", alt: "" },
    ],
  });
  assert.match(md, /Hello article\./);
  assert.match(md, /!\[One pic\]\(https:\/\/example\.com\/one\.jpg\)/);
  assert.match(md, /!\[image\]\(https:\/\/example\.com\/two\.png\)/);
  assert.equal((md.match(/one\.jpg/g) || []).length, 1, "dedupes images");
  assert.doesNotMatch(md, /data:image/);
  assert.match(md, /\[Source\]\(https:\/\/example\.com\/post\)/);
  const noImages = articleMarkdown({ url: "https://example.com/post", content: "Text", images: [{ url: "https://example.com/a.png" }] }, { includeImages: false });
  assert.doesNotMatch(noImages, /!\[/);
  assert.match(noImages, /\[Source\]/);
});

test("pull article is a power-menu action wired to standalone web fetch IPC with image materialization", () => {
  const app = readRendererSource();
  const superMenuView = readFileSync(new URL("../electron/renderer/features/super-menu-view.ts", import.meta.url), "utf8");
  const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
  const renderer = app + superMenuView + aiPanel;
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
  const superMenu = readFileSync(new URL("../electron/renderer/super-menu.js", import.meta.url), "utf8");
  assert.match(aiPanel, /from "\.\.\/\.\.\/article-clip\.js"/, "renderer imports the shared article module from electron/");
  for (const token of ["function openPullArticleDialog(", "webArticleFetch", "webArticleImage", "articleNeedsClarification(", "articleMarkdown(", "materializeAiPageImages("]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.match(aiPanel, /fetchImage:/, "image materializer accepts the article image fetcher");
  assert.match(main, /ipcMain\.handle\("web:article-fetch"/);
  assert.match(main, /net\.fetch/, "403 fallback goes through the browser network stack");
  assert.match(main, /ipcMain\.handle\("web:article-image"/);
  assert.match(preload, /webArticleFetch:/);
  assert.match(preload, /webArticleImage:/);
  assert.match(superMenu, /pull-article/);
  assert.match(superMenu, /Pull article from URL/);
  assert.match(renderer, /"pull-article"/);
  assert.match(renderer, /function openPullArticleDialog\([\s\S]{0,3000}URL[\s\S]{0,3000}what to pull/i);
  const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
  assert.match(guide, /Pull article from URL/i);
  assert.match(guide, /images/i);
});
