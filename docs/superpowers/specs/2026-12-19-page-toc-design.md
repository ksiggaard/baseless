# Page Table of Contents (scrollspy rail) — Design

**Date:** 2026-12-19
**Scope:** Renderer only (`toc.js` pure helpers + `app.js` + CSS).

## Intent

Pages with headings get a subtle right-aligned table of contents: a rail of small lines (one per heading) when idle, expanding into a card listing heading titles on hover, with the section currently in view highlighted.

## Goals

- Shown on pages with ≥ 2 headings (`h1`–`h4` blocks, non-empty text); hidden otherwise and on non-page views.
- Rail anchored at the right edge of the page content (inside `.page-container`, overlay; `position: sticky` within a zero-width wrapper above the content or absolute relative to `.main`); never overlaps the scrollbar; pointer events only on the rail itself.
- Idle: right-aligned stack of small horizontal lines; line length/indent reflects heading level (h1 longest/least indented → h4 shortest/most indented); the line for the heading currently in view is brighter and wider. Clicking a line jumps to that heading.
- Hover (over rail → expands into a rounded dark card): heading titles listed, indented by level, active entry in accent color, hover highlight; click smooth-scrolls to the heading.
- Scrollspy: on `.main` scroll (throttled with rAF), the active heading is the last heading whose top is above a threshold (e.g. 25% from the top of the scroll viewport, or the last visible).
- Pure helpers in `toc.js`: `extractHeadings(blocks) -> [{uid, level (1..4), text}]` (filters empty), `activeHeadingIndex(headings, tops, thresholdY) -> number` — unit-testable.

## Constraints

- Works with narrow and full width page containers (rail sits at the right edge of `.page-container`, which is centered/narrow or full).
- Must not re-render the editor on scroll (update classes only).
- No new npm deps.

## Approaches

- **Overlay rail inside page container + rAF scroll listener** (chosen): simple, no layout shift. Alternative: sidebar column — shifts content, rejected.
- **Hover expansion via CSS `:hover` + JS scrollspy classes** (chosen): no JS for expansion, only for active state and click.

## Left to the builder

- Card width (~240px), max-height with overflow for many headings, font sizes (12–13px), indentation (12px per level).
- Whether hover card appears to the left of the rail (yes, opens leftwards so it doesn't hit the window edge).
- Smooth scroll behavior and threshold value.
