import assert from "node:assert/strict";
import { test } from "node:test";
import { isSingleUrl, parseLinkLine, formatLinkLine, youtubeId, parseYouTubeTime, formatYouTubeTime, youtubeRangeFromUrl, youtubeEmbedSrc } from "../electron/renderer/link-block.js";

test("isSingleUrl accepts a bare http(s) URL and rejects prose/other schemes", () => {
  assert.equal(isSingleUrl("  https://example.com/a/b?x=1  "), "https://example.com/a/b?x=1");
  assert.equal(isSingleUrl("http://localhost:3000"), "http://localhost:3000");
  assert.equal(isSingleUrl("see https://example.com"), null);
  assert.equal(isSingleUrl("ftp://example.com"), null);
  assert.equal(isSingleUrl("https://example.com two words"), null);
  assert.equal(isSingleUrl("just text"), null);
  assert.equal(isSingleUrl(""), null);
});

test("format/parse round-trip preserves meta and style", () => {
  const meta = { title: 'He said "hi"', description: "Line1\nLine2", site: "Example", image: "assets/ab/x.png", videoId: "", fill: "", start: "", end: "" };
  const line = formatLinkLine({ style: "card", url: "https://example.com/page", meta });
  const parsed = parseLinkLine(line);
  assert.equal(parsed?.style, "card");
  assert.equal(parsed?.url, "https://example.com/page");
  assert.deepEqual(parsed?.meta, meta);
});

test("style conversion keeps url + meta", () => {
  const line = formatLinkLine({ style: "card", url: "https://a.test/", meta: { title: "A", description: "", site: "", image: "" } });
  const p = parseLinkLine(line)!;
  const urlLine = formatLinkLine({ ...p, style: "url" });
  assert.equal(parseLinkLine(urlLine)?.style, "url");
  assert.equal(parseLinkLine(urlLine)?.meta.title, "A");
});

test("parseLinkLine rejects non-link lines and supports missing meta json", () => {
  assert.equal(parseLinkLine("hello"), null);
  assert.equal(parseLinkLine("[link:card] https://x.test/"), null);
  assert.equal(parseLinkLine("[link:card] not-a-url {}"), null);
  const p = parseLinkLine("[link:url] https://x.test/ {}");
  assert.deepEqual(p?.meta, { title: "", description: "", site: "", image: "", videoId: "", fill: "", start: "", end: "" });
});

test("parseLinkLine supports the embed style with videoId meta", () => {
  const line = formatLinkLine({ style: "embed", url: "https://youtu.be/abc123XYZ", meta: { title: "Vid", videoId: "abc123XYZ" } });
  const p = parseLinkLine(line);
  assert.equal(p?.style, "embed");
  assert.equal(p?.meta.videoId, "abc123XYZ");
});

test("youtubeId extracts ids from common youtube URLs", () => {
  assert.equal(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://youtu.be/dQw4w9WgXcQ?t=10"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://www.youtube.com/embed/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://vimeo.com/123"), null);
  assert.equal(youtubeId("not a url"), null);
});


test("YouTube clip times parse, format, read from URLs and build embed sources", () => {
  assert.equal(parseYouTubeTime("90"), 90);
  assert.equal(parseYouTubeTime("1:30"), 90);
  assert.equal(parseYouTubeTime("1:02:03"), 3723);
  assert.equal(parseYouTubeTime("1m30s"), 90);
  assert.equal(parseYouTubeTime("90s"), 90);
  assert.equal(parseYouTubeTime(""), null);
  assert.equal(parseYouTubeTime("abc"), null);
  assert.equal(parseYouTubeTime("-5"), null);
  assert.equal(parseYouTubeTime("1:75"), null);
  assert.equal(formatYouTubeTime(90), "1:30");
  assert.equal(formatYouTubeTime(3723), "1:02:03");

  const range = youtubeRangeFromUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s&end=125");
  assert.deepEqual(range, { start: 90, end: 125 });
  assert.deepEqual(youtubeRangeFromUrl("https://youtu.be/dQw4w9WgXcQ?start=10"), { start: 10, end: null });

  const wrapper = youtubeEmbedSrc("http://127.0.0.1:3456", "dQw4w9WgXcQ", { start: 30, end: 90 });
  assert.equal(wrapper, "http://127.0.0.1:3456/youtube/dQw4w9WgXcQ?rel=0&start=30&end=90");
  const direct = youtubeEmbedSrc("", "dQw4w9WgXcQ", { meta: { start: "15", end: "45" } });
  assert.equal(direct, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&start=15&end=45");

  const line = formatLinkLine({ style: "embed", url: "https://youtu.be/dQw4w9WgXcQ", meta: { videoId: "dQw4w9WgXcQ", start: "12", end: "48" } });
  const parsed = parseLinkLine(line);
  assert.equal(parsed?.meta.start, "12");
  assert.equal(parsed?.meta.end, "48");
});
