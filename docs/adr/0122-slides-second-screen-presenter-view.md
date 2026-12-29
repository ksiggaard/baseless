# ADR-0122: Slides second screen and presenter view with speaker notes

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0094 (Slides page type), ADR-0099 (slide settings block)

## Context

Slides could be presented fullscreen on one screen, but there was no
PowerPoint-style second-screen mode: no per-slide speaker notes and no separate
presenter screen showing notes, slide controls and a smaller preview of the
slide. Presenters need their notes and controls while the audience sees the
large slide.

## Decision

- **Speaker notes live in the per-slide ` ```slide ` settings block** as an
  optional `notes` string (normalized line endings, trimmed; omitted when
  empty). The slide accordion renders a **Speaker notes** textarea at the
  bottom of every slide section (read-only when the page is read-only), which
  updates the settings block in place without rerendering per keystroke.
  Notes are excluded from slide layout/content and lighting the settings dot.
- **Second-screen button:** beside **Present** in the slides preview panel, a
  **Second screen** button opens a dedicated presenter window and starts the
  slide presentation in sync. On a multi-display setup the presenter window is
  placed on the other display while the presentation runs on the current
  screen; on a single display the presenter window floats above the in-app
  presentation.
- **Presenter window** (`electron/renderer/presenter.html` + `presenter.js` +
  `presenter.css`, preload `electron/presenter-preload.cjs`): shows the
  current slide's speaker notes, small current and next slide previews, slide
  and step counters, clock and elapsed timer, Start/Previous/Next/End
  controls, a slide jump menu and Exit. Keyboard shortcuts mirror the slideshow
  (arrows/Space/PageUp/PageDown/Home/End/Esc).
- **IPC protocol:** main renderer pushes full presenter state through
  `slides:presenter-open`/`slides:presenter-update`; main caches it, forwards
  `slides:presenter-state` to the presenter window and routes presenter
  navigation commands back as `slides:presenter-command` to the owning slide
  window. `slides:presenter-close`/`closed` keep both windows in sync; closing
  the presenter window exits the presentation. While presenter mode is active
  the presentation window gets a `presenter-mode` class that hides its control
  toggles and overview button; the presenter window is the sole control
  surface, with the current slide preview given the dominant area. Presenter placement is a pure
  helper (`electron/presenter-window.js`). Slide previews are serialized from
  the existing `renderSlideCanvas` DOM and inherit the active theme CSS
  variables, so all slide layouts/media/backgrounds render identically in the
  small preview without duplicating the slide renderer.

## Consequences

- Positive: presenter sees large speaker notes and controls on the second
  screen while the audience sees the big slide; works on single or multiple
  displays; notes travel with slides on reorder/copy/save; no new file format.
- Negative / costs: presenter updates serialize a small slide DOM snapshot on
  each slide/step change; slide preview in the presenter window is a snapshot
  (not interactive video playback/links); presenter window requires Electron
  IPC and cannot be used in a plain browser tab.
- Invariants: notes are stored only in ` ```slide ` JSON; presenter controls
  can only navigate an active presentation; closing either window tears down
  the linked presentation/presenter cleanly.

## Alternatives considered

- **Independent presenter window that renders slides itself:** would require
  duplicating the whole slide renderer and asset/database/theme logic; rejected
  in favour of serialized DOM snapshots from the main renderer.
- **Notes as a visible markdown block on the slide:** would appear on the
  audience slide and leak into layouts; rejected.
- **Second browser window loading the whole app in presenter mode:** heavier
  than a dedicated small presenter UI and harder to keep synchronized; rejected.
