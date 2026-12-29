# ADR-0029: Compress new images to WebP and cap them at 4K

- **Status:** accepted (image-icon storage folder superseded by ADR-0110)
- **Date:** 2026-12-22
- **Deciders:** Kasper (project owner)

## Context

Images uploaded to a workspace are stored under `assets/` (page images,
covers, link previews) and `attachments/` (uploaded icons). They are binary
files committed to Git when hosting is enabled, so large photos and
screenshots make repositories slow and bloated. Users should not normally
need images above 4K resolution, and want control over the trade-off between
detail and file size.

## Decision

- **Resize to 4K:** new raster images are scaled down proportionally so the
  longest side is at most `MAX_IMAGE_EDGE = 3840` px (4K UHD); smaller images
  are never upscaled.
- **Encode as WebP:** images are encoded with the browser canvas WebP encoder.
  Quality is a per-install preference `imageQuality` in `ui-prefs.json`
  (range 40–100, default 80), adjustable from **Settings → Application →
  Images** via a slider; higher means more detail, lower means smaller files.
- **Apply at every image storage path:** page images (picker, paste, drop,
  image URLs), covers, uploaded icons, link-preview thumbnails and annotated
  images all compress before calling `store_asset`/`set_icon`. The stored
  filename gets a `.webp` extension; content-addressed dedupe is unchanged.
- **Preserve SVG and GIF:** SVG vector images and GIFs (often animated) are
  stored unchanged so vectors stay sharp and animations survive. If a browser
  cannot decode/encode an image, the original bytes are stored as a safe
  fallback so uploads never fail.
- **Existing images are untouched:** no migration; older assets stay valid
  and keep their original format. `electron/image-compress.js` holds the pure
  helpers (`fitImageSize`, `replaceWithWebpName`, `normalizeImageQuality`,
  `shouldKeepOriginalImage`) shared with tests and the renderer canvas
  implementation.

## Consequences

- Positive: new image assets are much smaller, Git repositories grow more
  slowly, and users can choose quality vs size.
- Costs: WebP conversion is lossy at the chosen quality; some legacy
  software may not preview WebP outside the app; very large decodes use
  renderer memory briefly. No workspace format migration is needed.
- Invariants/tests: `test/image-compress.test.ts` pins the 3840 cap, quality
  clamp (40–100, default 80), `.webp` naming, SVG/GIF preservation and that
  all image storage paths go through compression; `test/ui-prefs.test.ts`
  pins persistence/normalisation of `imageQuality`.

## Alternatives considered

- **Keep original PNG/JPEG/GIF** — rejected: large binary files bloat Git
  history and slow sync.
- **Compress in Rust with an image crate** — rejected: adds a native codec
  dependency and cross-platform build weight; Chromium's canvas already
  decodes the formats the app accepts and encodes WebP.
- **Convert SVG/GIF too** — rejected: rasterising SVG loses sharpness and
  canvas conversion drops animated GIF frames.
- **Rewrite existing assets on upgrade** — rejected: a destructive migration
  and unnecessary since old assets remain usable.
