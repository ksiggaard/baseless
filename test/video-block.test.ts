import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  parseVideoLine, formatVideoLine, chooseVideoRecordingFormat, videoRecordingFilename,
  base64PayloadFromDataUrl, VIDEO_RECORDING_BITS_PER_SECOND, VIDEO_RECORDING_AUDIO_BITS_PER_SECOND,
} from "../electron/renderer/video-block.js";
import { parseMarkdownBlocks, looksLikeMarkdown } from "../electron/renderer/md-blocks.js";
import { navKind } from "../electron/renderer/block-nav.js";
import { fileFormatForName, canStoreFile, normalizeContentSettings } from "../electron/renderer/content-settings.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const mediaBlocks = readFileSync(new URL("../electron/renderer/features/audio-video-blocks.ts", import.meta.url), "utf8");
const renderer = app + mediaBlocks;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0088-video-blocks.md", import.meta.url), "utf8");

test("video block markdown line parses/formats and becomes a selectable video block", () => {
  const path = "assets/ab/abcdef.webm";
  assert.deepEqual(parseVideoLine(`[video](${path})`), { path });
  assert.equal(parseVideoLine("[video](https://example.com/v.mp4)"), null);
  assert.equal(parseVideoLine("[video](assets/ab/with space.mp4)"), null);
  assert.equal(parseVideoLine("just text"), null);
  assert.equal(formatVideoLine(path), `[video](${path})`);
  assert.throws(() => formatVideoLine("https://example.com/v.mp4"));
  const blocks = parseMarkdownBlocks(`Before\n\n[video](${path})\n\nAfter`);
  assert.deepEqual(blocks.map((b: any) => b.type), ["paragraph", "video", "paragraph"]);
  assert.equal(blocks[1]!.text, `[video](${path})`);
  assert.equal(looksLikeMarkdown(`[video](${path})`), true);
  assert.equal(navKind("video"), "select");
});

test("video recording format selection prefers WebM and names recordings by extension", () => {
  assert.equal(VIDEO_RECORDING_BITS_PER_SECOND, 2500000);
  assert.equal(VIDEO_RECORDING_AUDIO_BITS_PER_SECOND, 128000);
  const vp9 = chooseVideoRecordingFormat((mime: string) => mime.startsWith("video/webm"));
  assert.deepEqual(vp9, { mime: "video/webm;codecs=vp9,opus", extension: "webm" });
  const mp4 = chooseVideoRecordingFormat((mime: string) => mime.startsWith("video/mp4"));
  assert.deepEqual(mp4, { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" });
  const fallback = chooseVideoRecordingFormat(() => false);
  assert.deepEqual(fallback, { mime: "", extension: "webm" });
  assert.equal(videoRecordingFilename(vp9, 1234), "recording-1234.webm");
  assert.equal(videoRecordingFilename(mp4, 99), "recording-99.mp4");
  assert.equal(fileFormatForName("recording.webm"), "video");
  assert.equal(canStoreFile(normalizeContentSettings({ allowed_file_formats: ["video"] }), "recording.webm"), true);
  assert.equal(canStoreFile(normalizeContentSettings({ allowed_file_formats: ["audio"] }), "recording.webm"), false);
});

test("data URL base64 extraction handles codec parameters containing commas", () => {
  assert.equal(base64PayloadFromDataUrl("data:video/webm;codecs=vp9,opus;base64,QUJD"), "QUJD");
  assert.equal(base64PayloadFromDataUrl("data:video/webm;codecs=vp8,opus;base64,REVG"), "REVG");
  assert.equal(base64PayloadFromDataUrl("data:video/webm;base64,QUJD"), "QUJD");
  assert.equal(base64PayloadFromDataUrl("data:audio/webm;codecs=opus;base64,QUJD"), "QUJD");
  assert.equal(base64PayloadFromDataUrl("QUJD"), "QUJD");
});

test("video block UI offers file upload and webcam recording and renders local video", () => {
  for (const token of [
    "__video", "renderVideoBlock", "renderVideoRecordingBlock", "renderVideoBar",
    "openVideoChooser", "pickVideoFileForBlock", "startVideoRecording", "stopVideoRecording",
    "getUserMedia", "MediaRecorder", "parseVideoLine", "formatVideoLine",
    "video-block", "video-player", "data-video-path", "data-video-recording", "base64PayloadFromDataUrl",
    '"data-tool": "video"', "Choose video file", "Record with webcam",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.match(mediaBlocks, /getUserMedia\(\{[\s\S]{0,120}video:/);
  assert.match(mediaBlocks, /videoBitsPerSecond:\s*VIDEO_RECORDING_BITS_PER_SECOND/);
  assert.match(main, /ipcMain\.handle\("assets:pick-video"/);
  assert.match(preload, /pickVideo:\s*\(\)\s*=>\s*ipcRenderer\.invoke\("assets:pick-video"\)/);
  assert.match(main, /setPermissionRequestHandler/);
  assert.match(main, /video/);
  for (const sel of [".video-block", ".video-player", ".video-recording-card", ".video-rec-preview", ".video-bar"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /\/video/);
  assert.match(guide, /webcam/i);
  assert.match(adr, /video/i);
});
