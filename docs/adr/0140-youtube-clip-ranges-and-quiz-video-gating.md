# ADR-0140: YouTube clip ranges everywhere and video-gated quiz options

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0135 (quiz page type), ADR-0138 (quiz background/transition polish), ADR-0139 (per-question background/local play)

## Context

YouTube embeds needed start/end controls across normal page link blocks,
Slides embeds and quiz questions. Quiz questions with a YouTube video also
needed to keep answer options hidden until the video finishes, with the timer
starting only once options are available.

## Decision

- Extend `link-block.js` metadata with `start`/`end` and add pure helpers
  `parseYouTubeTime`, `formatYouTubeTime`, `youtubeRangeFromUrl` and
  `youtubeEmbedSrc`. Link block embeds expose a scissors clip popover
  (`link-clip-btn`) for seconds/`m:ss` start/end; the same range is used by
  Slides link-embed players and by quiz media parsed from link blocks or URLs.
- Quiz hidden settings accept per-question `videoStart`/`videoEnd` (whole
  seconds) overriding the media/link/URL range. Quiz preview question settings
  expose optional **Video starts (s)** and **Video ends (s)** fields when the
  question has YouTube media.
- The loopback YouTube wrapper forwards `start`/`end` and `enablejsapi=1` to the
  nocookie player and loads `/youtube/player.js`, which listens to player
  messages and posts `{ type: "baseless-youtube", event: "ended", videoId }` to
  the renderer (also treating a clip reaching `end` as ended).
- Quiz rooms mark questions with YouTube media as `waitingForVideo` with
  options withheld and no timer. Host presentation listens for the wrapper's
  ended message, completes the video gate (also honoring any `answerDelay`),
  then opens options and starts the question timer. A host **Show answer
  options** button (and `hostCommand("video-done")`) is a manual fallback.

## Consequences

- Positive: authors control YouTube clip ranges consistently, slides show
  actual players respecting clips, and quiz options unlock after the clip ends.
- Negative / costs: wrapper embeds rely on YouTube postMessage infoDelivery for
  automatic end detection; the manual host fallback covers blocked/offline
  players. Quiz host re-renders when options open, matching existing phase
  transitions.
- Invariants: video-gated questions reject answers until options are ready and
  start their timer only when options open; clip end times are ignored when not
  after start.

## Alternatives considered

- **Poll video duration in the renderer:** rejected — YouTube cross-origin
  durations are not reliably accessible without the iframe API/message channel;
  wrapper forwarding plus host fallback is simpler and works for clips.
- **Only URL query params for quiz clips:** rejected — per-question preview
  fields make clipping discoverable and override link/URL metadata cleanly.
