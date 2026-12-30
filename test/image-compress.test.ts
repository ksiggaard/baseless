import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  MAX_IMAGE_EDGE, DEFAULT_IMAGE_QUALITY, MIN_IMAGE_QUALITY, MAX_IMAGE_QUALITY,
  normalizeImageQuality, fitImageSize, replaceWithWebpName, imageMimeForName, shouldKeepOriginalImage,
} from "../electron/image-compress.js";
import { readRendererSource } from "./renderer-source.ts";

test("image compression limits are 4K and quality is normalised to a safe 40-100 range", () => {
  assert.equal(MAX_IMAGE_EDGE, 3840);
  assert.equal(DEFAULT_IMAGE_QUALITY, 80);
  assert.equal(MIN_IMAGE_QUALITY, 40);
  assert.equal(MAX_IMAGE_QUALITY, 100);
  assert.equal(normalizeImageQuality(undefined), 80);
  assert.equal(normalizeImageQuality("90"), 90);
  assert.equal(normalizeImageQuality(12), 40);
  assert.equal(normalizeImageQuality(400), 100);
  assert.equal(normalizeImageQuality("nope"), 80);
  assert.equal(normalizeImageQuality(82.6), 83);
});

test("fitImageSize scales oversized images down to 4K on the longest side without upscaling", () => {
  assert.deepEqual(fitImageSize(8000, 4000), { width: 3840, height: 1920 });
  assert.deepEqual(fitImageSize(3000, 6000), { width: 1920, height: 3840 });
  assert.deepEqual(fitImageSize(3840, 2160), { width: 3840, height: 2160 });
  assert.deepEqual(fitImageSize(1000, 500), { width: 1000, height: 500 });
  assert.deepEqual(fitImageSize(5000, 3333), { width: 3840, height: 2560 });
  assert.equal(fitImageSize(0, 100), null);
  assert.equal(fitImageSize(100, -1), null);
});

test("image names become .webp and SVG/GIF images are preserved", () => {
  assert.equal(replaceWithWebpName("photo.PNG"), "photo.webp");
  assert.equal(replaceWithWebpName("my.photo.jpeg"), "my.photo.webp");
  assert.equal(replaceWithWebpName("already.webp"), "already.webp");
  assert.equal(replaceWithWebpName("noext"), "noext.webp");
  assert.equal(replaceWithWebpName(""), "image.webp");
  assert.equal(replaceWithWebpName("folder/pic.jpg"), "pic.webp");
  assert.equal(imageMimeForName("pic.JPG"), "image/jpeg");
  assert.equal(imageMimeForName("icon.svg"), "image/svg+xml");
  assert.equal(imageMimeForName("x.unknown"), "");
  assert.equal(shouldKeepOriginalImage({ name: "icon.svg", mime: "image/svg+xml" }), true);
  assert.equal(shouldKeepOriginalImage({ name: "anim.gif", mime: "image/gif" }), true);
  assert.equal(shouldKeepOriginalImage({ name: "photo.png", mime: "image/png" }), false);
  assert.equal(shouldKeepOriginalImage({ name: "photo.jpg" }), false);
  assert.equal(shouldKeepOriginalImage({ name: "photo.webp", mime: "image/webp" }), false);
});

test("all image storage paths compress before saving and settings expose image quality", () => {
  const app = readRendererSource();
  const settingsApp = readFileSync(new URL("../electron/renderer/features/settings-application-card.ts", import.meta.url), "utf8");
  const prefs = readFileSync(new URL("../electron/ui-prefs.js", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  assert.match(app, /from "\.\.\/image-compress\.js"/);
  assert.match(app, /compressImageBase64/);
  assert.match(app + settingsApp, /imageQuality/);
  assert.match(settingsApp, /Image quality/);
  assert.match(prefs, /imageQuality/);
  assert.match(guide, /WebP/);
  assert.match(guide, /4K|3840/);
  assert.match(guide, /Image quality/);
});
