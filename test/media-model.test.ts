import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { mediaDisplayName, mediaContextLabel, filterMediaItems, summarizeMedia, normalizeMediaViewMode } from "../electron/renderer/media-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
const mediaBlocks = readFileSync(new URL("../electron/renderer/features/audio-video-blocks.ts", import.meta.url), "utf8");
const iconPicker = readFileSync(new URL("../electron/renderer/features/icon-picker.ts", import.meta.url), "utf8");
const renderer = app + mediaBlocks + sidebarView + iconPicker;
const mediaView = readFileSync(new URL("../electron/renderer/features/media-view.ts", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/05-search.md", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");

const items = [
  { path: "assets/aa/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png", name: "photo.png", kind: "image", size: 100, local: true, remote: false, orphan: false, references: [{ kind: "page", id: "DOC-1", title: "Home", context: "image", count: 2 }] },
  { path: "assets/bb/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webm", name: "clip.webm", kind: "video", size: 400, local: false, remote: true, orphan: true, references: [] },
  { path: "attachments/cc/cccccccccccccccccccccccccccccccc_logo.png", kind: "image", size: 50, local: true, remote: false, orphan: false, references: [{ kind: "database", id: "TBL-1", title: "Gallery", context: "icon", count: 1 }] },
  { path: "assets/dd/dddddddddddddddddddddddddddddddd.weba", name: "dddddddd….weba", kind: "audio", mime: "audio/webm", size: 200, local: true, remote: false, orphan: true, references: [] },
];

test("media display names preserve upload names and tidy legacy/hash names", () => {
  assert.equal(mediaDisplayName(items[0]!), "photo.png");
  assert.equal(mediaDisplayName(items[2]!), "logo.png");
  assert.equal(mediaDisplayName("assets/ab/abcdef0123456789abcdef0123456789.webp"), "abcdef01….webp");
  assert.equal(mediaDisplayName("assets/ab/abcdef0123456789abcdef0123456789"), "abcdef01…");
  assert.equal(mediaContextLabel("slide_background"), "Slide background");
  assert.equal(mediaContextLabel("video"), "Video");
});

test("filterMediaItems filters by kind, orphan status and search over names/references", () => {
  assert.deepEqual(filterMediaItems(items, { kind: "image" }).map((i: any) => i.path), [items[0]!.path, items[2]!.path]);
  assert.deepEqual(filterMediaItems(items, { kind: "audio" }).map((i: any) => i.path), [items[3]!.path]);
  assert.deepEqual(filterMediaItems(items, { filter: "orphans" }).map((i: any) => i.path), [items[1]!.path, items[3]!.path]);
  assert.deepEqual(filterMediaItems(items, { query: "audio" }).map((i: any) => i.path), [items[3]!.path], "searching audio finds hash-named orphans");
  assert.deepEqual(filterMediaItems(items, { query: "gallery" }).map((i: any) => i.path), [items[2]!.path]);
  assert.deepEqual(filterMediaItems(items, { query: "clip" }).map((i: any) => i.path), [items[1]!.path]);
  assert.deepEqual(summarizeMedia(items), { total_count: 4, total_bytes: 750, orphan_count: 2, orphan_bytes: 600, remote_count: 1 });
});

test("media view mode defaults to cards and supports list", () => {
  assert.equal(normalizeMediaViewMode(null), "cards");
  assert.equal(normalizeMediaViewMode("cards"), "cards");
  assert.equal(normalizeMediaViewMode("list"), "list");
  assert.equal(normalizeMediaViewMode("other"), "cards");
});

test("media library and picker wiring is present in renderer", () => {
  for (const token of [
    "openMediaLibrary", "loadMediaLibrary", "renderMediaView", "openMediaLibraryPicker",
    "deleteMediaItem", "deleteOrphanMedia", "pickMediaUpload", "toggleMediaGitExcluded",
    "mediaSetGitExcluded", "media_library", "delete_media",
    "setMediaView", "media-card", "media-cards", "media-view-toggle",
  ]) {
    assert.ok((app + mediaView).includes(token), `renderer includes ${token}`);
  }
  assert.match(sidebarView, /title: "Media — images, videos, audio and files", active: state\.selection\.kind === "media", run: \(\) => openMediaLibrary\(\)/);
  assert.match(app, /kind === "media"/);
  assert.match(app, /sel\.kind === "media"/);
  assert.match(renderer, /openMediaLibraryPicker\(\{ kind: "image"/);
  assert.match(renderer, /openMediaLibraryPicker\(\{ kind: "video"/);
  assert.match(renderer, /openMediaLibraryPicker\(\{ kind: "audio"/);
  assert.match(mediaView, /MEDIA_VIEW_MODES/);
  assert.match(mediaView, /media-card/);
  assert.match(mediaView, /media-cards/);
  assert.match(css, /\.media-cards\s*\{[^}]*flex-direction:\s*column/);
  assert.match(css, /\.media-card\s*\{[^}]*border:\s*1px solid var\(--line\)/);
  assert.match(guide, /Media library/);
});
