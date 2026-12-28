# ADR-0088: Local video page blocks with file upload and webcam recording

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Baseless maintainers
- **Extends:** ADR-0039 (workspace content settings), ADR-0059 (audio blocks)

## Context

Pages can already embed images and audio, but there is no first-class local
video block. Users want to upload an existing video file or record a short
video with the computer's webcam and keep it in the workspace alongside the
page, with native playback controls.

## Decision

- **Block format:** add a first-class `video` block stored in page markdown as
  a standalone `[video](assets/...)` line. Only standalone workspace-relative
  `assets/...` paths become video blocks; remote URLs and inline occurrences
  stay paragraph text. Core parses/serializes `BlockType::Video`; the renderer
  mirrors it in `md-blocks.js`, treats it as a selectable non-editable block
  (`block-nav.js`), and renders a native `<video controls preload="metadata"
  playsinline>` player pointing at the asset URL.
- **Storage and upload:** files use the existing `store_asset` protocol
  command in `assets/`, subject to the workspace `video` file-format category
  (`content-settings.js` / core `FILE_FORMATS`). The Electron main process adds
  `assets:pick-video` (preload `pickVideo()`) with a native open dialog
  filtered to video extensions; content settings can disable video.
- **Webcam recording:** the chooser shows **Choose video file** and **Record
  with webcam** (the record action is disabled when `getUserMedia` or
  `MediaRecorder` is unavailable). Recording requests `getUserMedia({ video,
  audio })` (falling back to video-only if audio capture fails), picks the best
  supported `MediaRecorder` format (`video/webm;codecs=vp9,opus` preferred,
  VP8/WebM, then MP4/AVC), records video at 2.5 Mbps and audio at 128 kbps,
  shows a live muted webcam preview with elapsed timer, and supports
  stop/save or discard. A red inline recording card stays on the source page;
  leaving the page moves recording controls to a thin bottom bar until the
  user returns. Stopping stores the blob as a workspace asset and inserts or
  appends the video block on the originating page.
- **Permissions:** Electron's media permission handlers allow only the local
  app renderer for audio/video capture (never arbitrary web content).
- **Docs/tests:** update the Pages guide with `/video`, upload/webcam
  recording and playback; `core/tests/video_blocks.rs` and
  `test/video-block.test.ts` pin markdown round-trip, format choice, UI/IPC
  wiring and permissions.

## Consequences

- Positive: local video is first-class page content with native playback;
  recordings stay compact in WebM and work offline; no schema change or new
  protocol command is required.
- Negative: recording is buffered in memory before storage; webcam/microphone
  permission depends on the host OS; very long recordings are limited by
  available memory.
- Invariants: only standalone `[video](assets/...)` lines are blocks; video
  assets respect workspace content settings and read-only workspaces.

## Alternatives considered

- **Embed only via external links** — rejected: no offline playback, upload
  or webcam recording, and no workspace asset ownership.
- **Store video as raw attachments with a code fence** — rejected: a
  first-class block gives native controls and selectable/non-editable block
  semantics consistent with images and audio.
- **Transcode recordings in the core** — rejected: adds ffmpeg/codec
  dependencies; `MediaRecorder` WebM is built into Chromium/Electron.
