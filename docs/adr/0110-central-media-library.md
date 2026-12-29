# ADR-0110: Central media library, reusable media picker, references and orphans

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper Siggaard (project owner)
- **Supersedes:** image-icon storage folder in ADR-0029 (attachments/ → assets/); extends ADR-0083 (S3 overview)

## Context

Assets were uploaded into two folders (`assets/` for images/audio/video/link
previews/slide backgrounds, `attachments/` for image icons) with no central
inventory. The S3 file card listed every eligible workspace file, but the app
had no place to browse all media, see where a file was used, find orphaned
files, or reuse an existing file when inserting an image/video/audio block.
Large media also made it important to keep media out of Git and in one place
for S3 management.

## Decision

- **One canonical media folder:** all new uploads (images, videos, audio,
  link previews, slide backgrounds, covers and image icons) are stored
  content-addressed under `assets/` via `store_asset`. `attachments/` remains
  supported read-only for legacy workspaces and appears in the library.
  `store_asset` records the original uploaded filename in `workspace.json`
  `media.names` for readable library/picker names without changing the
  deduplicated on-disk path. Legacy `<sha>_<name>` attachment names fall back
  to the readable suffix.
- **Core inventory + references:** new read-only protocol command
  `media_library` scans `assets/` and `attachments/` plus the S3 manifest
  `workspace.json storage.files` (so S3-only files remain visible). It returns
  each item's path/name/kind/mime/size/local/remote/uploaded state, references
  and orphan flag, plus summary totals. Ambiguous video containers (`.webm`/
  `.mkv`/`.mp4`/`.mov`) are classified as audio when their container headers
  have only audio tracks (bounded header read), or when referenced from an
  audio block and not a video block; missing audio extensions (`.wma`, `.mid`,
  `.aiff`, …) map to proper audio MIME types. Search includes kind/mime so
  hash-named orphan audio is findable by typing “audio”. References are scanned from current
  page documents (body lines classified as image/video/audio/content/
  slide_background/link_preview and frontmatter cover/icon/property values),
  database covers/icons, and the workspace image icon; repeated references
  are counted per source and context. `delete_media` deletes a local file only
  when unreferenced (or explicit `force`), validates paths under
  `assets/`/`attachments/`, rejects read-only workspaces and removes the name
  record. `clean_orphaned_assets` now uses the same reference scan so it keeps
  database icons and workspace icons instead of deleting them.
- **Media view:** **Media** sits in the sidebar next to Library/Calendar (and
  the compact rail). It lists all files with thumbnails/icons, kind/size/path,
  local/S3 badges (download, remove-local, remove-S3 actions), clickable
  reference chips (page/database/workspace + context/count), orphan badges and
  search/kind/orphan filters. It supports a **Cards** view (default: vertical
  list of card containers with larger thumbnails) and a compact **List** view,
  remembered per install in `localStorage["baseless.mediaView"]`. It can upload
  any file (`assets:pick-file`),
  delete individual or all orphaned files (deleting local + remote S3 copies
  where applicable), and exposes a workspace-level **Keep media out of Git**
  toggle.
- **Reusable picker:** `openMediaLibraryPicker({ kind, title, onPick })` is a
  searchable modal over the same inventory with an Upload-new button
  (compresses images and stores in `assets/`). Image blocks (slash `/image`),
  video/audio choosers, slide backgrounds, covers and image icons all offer
  the library picker; image icons reuse a path via `set_icon image_path`
  instead of re-uploading bytes. Video/audio keep their local-file and
  recording options.
- **Git exclusion:** workspace setting `workspace.json media.exclude_from_git`
  is set through `workspace_set_media` (main IPC `media:set-git-excluded`).
  The main Git worker writes/removes a managed block in `.gitignore`
  (`assets/`, `attachments/`) and runs `git rm --cached -r --ignore-unmatch`
  for existing tracked media while keeping local copies; existing Git history
  is not rewritten. `ensureMetaFiles` respects the setting on init/sync.
- **Docs/tests:** `core/tests/media.rs` covers inventory/references/orphans,
  remote-only manifest entries, safe deletion/read-only, icon reuse and orphan
  cleanup; `test/media-model.test.ts` covers pure helpers and renderer wiring;
  `test/git-workspace.test.ts` covers media Git exclusion/untracking; guide
  pages 05/06/07 document the feature and new commands.

## Consequences

- Positive: every image/video/audio/file has one inventory with reference
  tracking and orphan overview; media can be reused across pages/blocks/slides
  without duplicating files; S3-only files are visible and manageable from the
  media view; icons and all new uploads share one `assets/` folder; users can
  keep media out of Git while preserving local files.
- Negative / costs: reference scanning reads page markdown and scans metadata
  on each `media_library` request (fine for typical workspaces; not cached);
  original upload names are stored in `workspace.json` and therefore sync with
  Git; existing Git history is not rewritten when excluding media; legacy
  `attachments/` paths are not moved automatically.
- Invariants: content-addressed paths and dedupe by bytes stay unchanged;
  page/database markdown/protocol formats remain compatible; media library
  requests work in read-only workspaces; referenced files cannot be deleted
  through `delete_media` without explicit force; existing `assets/` and
  `attachments/` links keep resolving.
