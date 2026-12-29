# ADR-0123: Slides locked theme, refined motion and presenter layouts/rich notes

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0099 (slides transitions/settings), ADR-0122 (second-screen presenter view)

## Context

Slideshows followed the active app color theme, so a deck looked different
whenever the app theme changed. Transitions existed but were basic, presenter
second-screen space was fixed, speaker notes could only be viewed (not edited)
there, and note text had no Markdown formatting or bullet rendering.

## Decision

- **Per-slideshow locked color theme:** `properties.slide_theme` stores an
  optional general-scheme id for the page. `resolveSlideshowTheme(lockId,
  activeTheme, fontOptions)` in `themes.js` resolves it into CSS variables,
  using the active app theme when unlocked. An unknown/unavailable lock (for
  example `system` without Omarchy) returns `{ locked: false, fallback: true }`
  and the active theme's variables rather than an arbitrary palette. The slide
  settings popover exposes **Slideshow color theme** (`Follow active theme` or
  a locked general scheme) and saves via `savePageProperties(pageId, {
  slide_theme })`. Locked decks get inline CSS variables plus
  `data-slide-theme-lock` on each `.slide-canvas`; `applyTheme` refreshes them
  live for Omarchy changes. Unlocked decks inherit the document theme. The
  presenter state passes resolved `themeVars` so previews and presenter chrome
  match the deck's locked theme.
- **Refined transitions and motion:** `SLIDE_TRANSITIONS` adds `push`, `cover`,
  `flip`, `blur`, `rise` and `wipe` alongside `slide`, `fade`, `zoom` and
  `none`. `goToSlide` uses longer spring-like Web Animations on the outgoing
  snapshot and incoming canvas (3D flip perspective, clip-path wipe, cover
  depth/dim, blur/rise/zoom scale). `playSlideEntrance` staggers content
  elements into place after a change (`.slide-content-enter`), revealed steps
  get a delayed blur/rise `.slide-step-enter` animation, overview thumbnails
  cascade in, and the player chrome gets a subtle glass/glow polish. All
  motion respects `prefers-reduced-motion`.
- **Presenter layout picker:** `presenter-model.js` exports
  `PRESENTER_LAYOUTS` (`slides`, `balanced`, `notes`, `stack` with labels and
  hints) and `normalizePresenterLayout`. The presenter top bar renders
  `.presenter-layout-picker` buttons; selecting one applies a
  `presenter-layout-<id>` class on `.presenter-app` that changes the grid
  proportions/stacking (`.presenter-layout-balanced|notes|stack .presenter-main`)
  and persists in `localStorage` (`baseless.presenterLayout`).
- **Rich editable speaker notes:** Notes remain Markdown in the ` ```slide `
  `notes` field. `notes-markdown.js` `renderSpeakerNotes` reuses the safe
  `renderAiMarkdown` renderer; the presenter shows styled `.presenter-notes-rich`
  HTML (headings, emphasis, code, lists, quotes, tables, links). Editing is
  read-only by default; the **Edit notes** button unlocks a textarea editor and
  formatting toolbar (`applyNotesFormat` handles bold, italic, code, bullet,
  numbered, heading toggles and selection restoration). Edits debounce and send
  `{ type: "notes", index, pageId, notes }` over the existing
  `slides:presenter-command` IPC; the main window handles it in
  `handleSlidesPresenterCommand` via `setSlideSpeakerNotes` and updates the
  editor textarea, flagging a rerender on close. `notesEditable` in the
  presenter state reflects page/workspace/row read-only status.
- **Docs/tests:** guide updated; `test/slide-lock-theme-and-presenter-editing.test.ts`
  pins theme resolution/fallback, transition model, presenter layout/format
  helpers, rich Markdown rendering, source wiring, CSS and ADR index entry.

## Consequences

- Positive: decks keep a chosen palette everywhere; fallback is safe; motion
  feels more deliberate; presenters can choose panel proportions and edit
  formatted notes without leaving the presenter window.
- Negative / costs: more CSS/transition branches to maintain; presenter note
  edits round-trip through the main window IPC and rely on autosave; locked
  theme canvases need inline variable refresh on live Omarchy changes.
- Invariants: unlocked decks follow the active theme; invalid locks never
  produce a broken palette; notes never appear on audience slides; presenter
  editing still respects read-only/locked pages; reduced motion skips motion.

## Alternatives considered

- **Store locked theme in the slide settings block:** rejected — a color theme
  applies to the whole slideshow/page, so a page property is the right scope;
  per-slide overrides are not needed.
- **Duplicate the slide renderer in the presenter window:** still avoided;
  snapshots carry resolved theme variables and Markdown notes are rendered by
  the shared safe notes helper.
- **Always-editable presenter notes:** rejected — accidental edits while
  presenting are too easy; an explicit unlock button keeps notes read-only by
  default.
