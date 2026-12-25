# ADR-0059: Audio blocks with file import, microphone recording and persistent bar

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0004 (refs & edges), ADR-0039 (workspace content settings)

## Context

Pages need audio: a user should be able to attach an audio file or record from
the microphone, play it on the page, scrub the progress, and keep playback or
recording active while navigating between pages. Recordings must stay compact
and use a broadly playable format, and everything must work offline in the
local workspace.

## Decision

- **Block format:** a new first-class `audio` block stored in page markdown as
  a standalone `[audio](assets/...)` line. Only standalone workspace-relative
  `assets/...` paths become audio blocks; remote URLs or inline occurrences stay
  paragraph text. Core parses/serializes `BlockType::Audio` identically to other
  non-text blocks; the renderer mirrors it in `md-blocks.js` and treats it as a
  selectable non-editable block (`block-nav.js`).
- **Storage and formats:** files are stored through the existing
  `store_asset` protocol command in `assets/`. The `audio` format category
  (`AUDIO_EXTS` in core and `content-settings.js`) includes `weba` for
  recordings. Import uses a native Electron open dialog (`assets:pick-audio`
  IPC, exposed as `window.baseless.pickAudio()`) filtered to audio extensions;
  content settings can disable audio.
- **Recording:** uses the browser `MediaRecorder` API with microphone capture
  (`navigator.mediaDevices.getUserMedia({ audio: true })`). The renderer selects
  the best supported compact Opus format (`audio/webm;codecs=opus` preferred,
  `.weba`), falling back to Ogg/Opus, MP4/AAC or the platform default. Audio is
  recorded at 128 kbps (`AUDIO_RECORDING_BITS_PER_SECOND`), with a
  `AnalyserNode` driving a live waveform canvas and an elapsed-time timer.
  Electron grants media permission only to the local app renderer for audio
  (never video).
- **Persistence and UI:** a renderer-global audio controller owns a single
  `Audio` element and recording state, so playback/recording survives page
  changes. On-page blocks render play/pause, elapsed/total time, a live
  spectrogram canvas and a scrub range input. Each rendered block probes its
  asset metadata before playback; when a file reports non-finite duration
  (`Infinity`/`NaN`, as MediaRecorder WebM/Opus files do because they omit the
  duration header), the probe seeks far past the end (`currentTime = 1e101`) and
  listens for `durationchange`/`timeupdate`/`seeked` so Chromium scans the file
  and caches the finite duration before play.
- **Live spectrogram:** on first playback the renderer lazily creates a Web
  Audio graph (`AudioContext` → `createMediaElementSource` → `AnalyserNode`
  with `fftSize = 256` → destination) for the singleton audio element and
  resumes it inside the play gesture. While playing, a `requestAnimationFrame`
  loop samples `getByteFrequencyData` every ~70 ms; `audioSpectrogramColumn`
  maps the bins into 24 low-to-high logarithmic energy rows and
  `audioSpectrogramColor` maps energy to a dark-to-bright heat ramp. Up to 192
  columns are kept as scrolling history and drawn on `canvas.audio-spectrogram`
  elements in both the inline audio block and the persistent bottom playback
  bar (newest on the right, glowing border while playing). The history resets
  on new tracks, restarts and scrubs; pause/ended/error stops the animation
  loop and leaves the last frame visible. Recording continues to use its own
  live waveform card. While the source page is active, recording controls render inline in
  the page as a red recording card with waveform, timer, discard and stop/save
  buttons. Only when the user leaves the source page do the controls move into
  a thin bottom bar in the app shell: the recording bar is red with waveform,
  timer, source-page shortcut, discard and stop/save buttons; the playback bar
  shows controls, elapsed time, scrubber and a source-page button. Returning to
  the source page moves the controls back inline and hides the bottom bar.
  Stopping a recording stores the blob and appends the audio block to the
  originating page (even if the user navigated away).
- **Docs:** `docs/guide/docs/02-pages.md` documents `/audio`, recording,
  playback, scrubbing, waveform and the bottom bar.

## Consequences

- Positive: audio files and recordings are first-class page content stored as
  ordinary workspace assets; playback/recording survives navigation; playback
  shows a live spectrogram in both the inline player and bottom bar; no schema
  change or new protocol command is required; recordings are compact and
  seekable in Chromium-based Electron.
- Negative / costs: WebM/Opus (`.weba`) is not playable outside Chromium/Safari
  on some older players; microphone permission depends on the host OS; live
  waveform is visual only and not persisted; recordings longer than memory
  limits are buffered in the renderer before upload.
- Invariants/tests: `core/tests/audio_blocks.rs` pins parsing/round-trip and
  format classification; `test/audio-block.test.ts` pins markdown helpers,
  time formatting, format selection, waveform sampling, content settings,
  early WebM duration probing before playback, spectrogram frequency/heat
  mapping and analyser/canvas wiring, Electron IPC/permission wiring, styles,
  guide and ADR references.

## Alternatives considered

- **Store audio as generic attachments/links only:** rejected; no inline
  player, scrubbing, timer or record flow.
- **Compress recordings to MP3 in the renderer:** rejected; no native encoder
  without a large dependency, while MediaRecorder Opus is built in, compact and
  high quality at 128 kbps.
- **Server-side/core audio conversion:** rejected; adds heavy codec
  dependencies and ffmpeg to the Rust core for little benefit.
- **Keep the player only inside the page:** rejected; navigating away would
  stop playback/recording, contrary to the persistent-bar requirement.
