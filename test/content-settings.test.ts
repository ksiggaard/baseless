import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  FILE_FORMATS, FILE_FORMAT_LABELS, DEFAULT_CONTENT_SETTINGS,
  normalizeContentSettings, fileFormatForName, canStoreFile,
} from "../electron/renderer/content-settings.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const workspaceView = readFileSync(new URL("../electron/renderer/features/workspace-view.ts", import.meta.url), "utf8");
const iconPicker = readFileSync(new URL("../electron/renderer/features/icon-picker.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const editorCommands = readFileSync(new URL("../electron/renderer/features/editor-commands.ts", import.meta.url), "utf8");
const renderer = app + iconPicker + appShell + editorCommands;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guideWorkspace = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const guidePages = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const guideCommands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");

test("content settings default to allowing everything and normalize partial/malformed data", () => {
  assert.deepEqual([...FILE_FORMATS], ["images", "audio", "video", "documents", "other"]);
  assert.deepEqual(FILE_FORMAT_LABELS, { images: "Images", audio: "Audio", video: "Video", documents: "Documents", other: "Other files" });
  assert.deepEqual(normalizeContentSettings(null), DEFAULT_CONTENT_SETTINGS);
  assert.deepEqual(normalizeContentSettings({}), DEFAULT_CONTENT_SETTINGS);
  assert.deepEqual(normalizeContentSettings({ allow_emojis: false, allowed_file_formats: [] }), {
    ...DEFAULT_CONTENT_SETTINGS,
    allow_emojis: false,
    allowed_file_formats: [],
  });
  assert.deepEqual(normalizeContentSettings({
    allow_images: false, allow_cover_images: false, allow_icon_images: false, allow_icon_colors: false,
    allowed_file_formats: ["documents", "images", "documents", "bogus"],
  }).allowed_file_formats, ["images", "documents"]);
  // Explicit false booleans survive; non-boolean junk falls back to defaults.
  assert.deepEqual(normalizeContentSettings({ allow_emojis: "no", allow_icon_colors: false }), {
    ...DEFAULT_CONTENT_SETTINGS,
    allow_icon_colors: false,
  });
  // Defensive copy: mutating a normalized result cannot corrupt defaults.
  const one = normalizeContentSettings(null);
  one.allowed_file_formats.push("audio");
  assert.deepEqual(DEFAULT_CONTENT_SETTINGS.allowed_file_formats, ["images", "audio", "video", "documents", "other"]);
  assert.deepEqual(normalizeContentSettings(null).allowed_file_formats, ["images", "audio", "video", "documents", "other"]);
});

test("file format classification covers images, audio, video, documents and other files", () => {
  assert.equal(fileFormatForName("photo.PNG"), "images");
  assert.equal(fileFormatForName("icon.svg"), "images");
  assert.equal(fileFormatForName("song.mp3"), "audio");
  assert.equal(fileFormatForName("clip.MP4"), "video");
  assert.equal(fileFormatForName("report.pdf"), "documents");
  assert.equal(fileFormatForName("sheet.xlsx"), "documents");
  assert.equal(fileFormatForName("archive.zip"), "other");
  assert.equal(fileFormatForName("README"), "other");
  assert.equal(fileFormatForName("dir/pic.png"), "images");
  assert.equal(fileFormatForName("trailing."), "other");
  const s = normalizeContentSettings({ allowed_file_formats: ["images", "documents"] });
  assert.equal(canStoreFile(s, "photo.png"), true);
  assert.equal(canStoreFile(s, "images"), true);
  assert.equal(canStoreFile(s, "song.mp3"), false);
  assert.equal(canStoreFile(s, "report.pdf"), true);
  assert.equal(canStoreFile({ allowed_file_formats: [] }, "photo.png"), false);
});

test("renderer reads and updates workspace content settings through workspace_set_content", () => {
  assert.match(workspaceView, /from "\.\.\/content-settings\.js"/);
  for (const key of ["allow_emojis", "allow_images", "allow_cover_images", "allow_icon_images", "allow_icon_colors", "allowed_file_formats"]) {
    assert.ok(workspaceView.includes(key), `workspace view uses ${key}`);
  }
  for (const phrase of [
    "Allow emojis", "Allow images", "Allow cover images", "Allow icon images", "Allow colored icons",
    "Allowed file formats", "New Git-enabled workspaces start with all file formats off",
  ]) {
    assert.ok(workspaceView.includes(phrase), `workspace settings UI mentions ${phrase}`);
  }
  assert.match(workspaceView, /api\.request\("workspace_set_content",/);
  assert.match(app, /content: normalizeContentSettings\(info\.content\)/);
  assert.match(css, /\.workspace-content-settings\s*\{/);
});

test("content settings are enforced in the renderer pickers, images, covers and icons", () => {
  // Icons are always available; emoji/image/colour options follow the workspace policy.
  assert.match(renderer, /const allowEmojis = contentSettings\(\)\.allow_emojis/);
  assert.match(renderer, /allowIconImages/);
  assert.match(renderer, /if \(!allowIconColors\) return null/);
  assert.match(renderer, /contentSettings\(\)\.allow_icon_colors \?/);
  // Image insertion is blocked on all paths.
  assert.match(renderer, /if \(!canAddImages\(\)\)[\s\S]{0,160}showToast/);
  assert.match(renderer, /c\.type !== "__image" \|\| canAddImages\(\)/);
  // Cover controls are hidden/blocked when cover images are disabled.
  assert.match(renderer, /allow_cover_images[\s\S]{0,200}openCoverPopover/);
  assert.match(renderer, /contentSettings\(\)\.allow_cover_images/);
});

test("guide documents workspace content settings and Git file-format defaults", () => {
  assert.match(guideWorkspace, /Content settings/);
  assert.match(guideWorkspace, /Allow emojis/);
  assert.match(guideWorkspace, /Allowed file formats/);
  assert.match(guideWorkspace, /Git-enabled workspaces/);
  assert.match(guideWorkspace, /all file formats off|file formats.*off/i);
  assert.match(guidePages, /Tabler icon|Tabler icons/);
  assert.match(guideCommands, /workspace_set_content/);
});
