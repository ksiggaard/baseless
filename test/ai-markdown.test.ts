import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { renderAiMarkdown } from "../electron/renderer/ai-markdown.js";
import { readRendererSource } from "./renderer-source.ts";

test("AI markdown renders headings, paragraphs and inline formatting", () => {
  const html = renderAiMarkdown("# Plan\n\nThis is **bold**, *italic*, ~~gone~~ and `code`.\nSecond line.");
  assert.match(html, /<h1>Plan<\/h1>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>italic<\/em>/);
  assert.match(html, /<del>gone<\/del>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /Second line\./);
  assert.match(html, /<br>/);
});

test("AI markdown renders lists, nested lists, task lists and blockquotes", () => {
  const html = renderAiMarkdown("- one\n- [x] done\n  - nested\n\n1. first\n2. second\n\n> quoted **text**");
  assert.match(html, /<ul>/);
  assert.match(html, /<li>one<\/li>/);
  assert.match(html, /ai-md-task/);
  assert.match(html, /nested/);
  assert.match(html, /<ol>/);
  assert.match(html, /<li>first<\/li>/);
  assert.match(html, /<blockquote><p>quoted <strong>text<\/strong><\/p><\/blockquote>/);
});

test("AI markdown renders fenced code blocks and tables safely", () => {
  const md = "```js\nconst x = 1 < 2 && true;\n```\n\n| Name | Score |\n| --- | ---: |\n| Alice | 10 |\n| Bob | **20** |";
  const html = renderAiMarkdown(md);
  assert.match(html, /<pre class="ai-md-code" data-lang="js"><code class="language-js">const x = 1 &lt; 2 &amp;&amp; true;<\/code><\/pre>/);
  assert.match(html, /<table>/);
  assert.match(html, /<th>Name<\/th>/);
  assert.match(html, /<th style="text-align:right">Score<\/th>/);
  assert.match(html, /<td>Alice<\/td>/);
  assert.match(html, /<strong>20<\/strong>/);
});

test("AI markdown escapes raw HTML and rejects unsafe link schemes", () => {
  const html = renderAiMarkdown("<script>alert(1)</script> [bad](javascript:alert(1)) [ok](https://example.com)");
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /href="javascript:/i);
  assert.match(html, /bad/);
  assert.match(html, /<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">ok<\/a>/);
  const internal = renderAiMarkdown("| Page | Link |\n| --- | --- |\n| Home | [Open](baseless://page/DOC-123) |\n| Tasks | [List](baseless://database/TBL-456) |");
  assert.match(internal, /href="baseless:\/\/page\/DOC-123"/);
  assert.match(internal, /href="baseless:\/\/database\/TBL-456"/);
  const badInternal = renderAiMarkdown("[bad](baseless://settings/x)");
  assert.doesNotMatch(badInternal, /href="baseless:/);
});

test("assistant messages render markdown while user messages stay plain text", () => {
  const app = readRendererSource();
  const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const prompt = readFileSync(new URL("../electron/ai-prompt.js", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
  assert.match(aiPanel, /import \{[^}]*renderAiMarkdown[^}]*\} from "\.\.\/ai-markdown\.js"/);
  const assistant = /if \(msg\.role === "assistant"\)[\s\S]{0,900}\n    \}/.exec(aiPanel)?.[0] ?? "";
  assert.match(assistant, /innerHTML = renderAiMarkdown/);
  assert.match(assistant, /ai-md/);
  const user = /if \(msg\.role === "user"\)[\s\S]{0,500}\n    \}/.exec(aiPanel)?.[0] ?? "";
  assert.doesNotMatch(user, /renderAiMarkdown/, "user messages are plain text");
  assert.match(css, /\.ai-md/);
  assert.match(css, /\.ai-md pre\b/);
  assert.match(prompt, /Markdown/i);
  assert.match(guide, /Markdown/i);
  assert.match(guide, /rich text/i);
});
