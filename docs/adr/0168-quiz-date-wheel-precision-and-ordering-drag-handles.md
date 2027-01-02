# ADR-0168: Quiz date wheels match the question precision; ordering uses drag handles

- **Status:** accepted
- **Date:** 2027-01-02
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0135 (quiz page type), ADR-0161 (quiz date wheel picker)

## Context

- The date picker (ADR-0161) rendered a wheel for **every** unit from century
  down to the question's precision: a year question showed century, decade
  and year wheels; a day question showed all five. On a 1960–1969 decade
  question the grid alignment also offered 1970s as a selectable decade, past
  the end of the range.
- Clicking a row in a wheel stepped from the current value by `offset`, and
  the century/decade wheels rounded the pick to the grid — picking a coarse
  value (or the already-selected row) could wipe or reset the finer parts of
  the pick on the host.
- Ordering questions used ↑ / ↓ buttons next to each row; players wanted to
  drag rows instead.

## Decision

1. **Date picker columns** (`datePickerState` in `electron/renderer/quiz-model.js`,
   mirrored in `electron/web-client/quiz.js`):
   - `century` → one `century` wheel; `decade` → one `decade` wheel; `year` →
     one `year` wheel; `month` → `year`, `month`; `day` → `year`, `month`,
     `day`.
   - `datePickerYearRange` aligns `min` down and `max` down to the precision
     grid, so the last selectable decade/century is the one containing the
     range end (1940–1969 → decades 1940s, 1950s, 1960s).
   - `datePickerPick(question, value, field, nextValue)` changes one part of
     the pick and keeps the rest (year pick keeps month/day; month pick keeps
     year/day and clamps the day to the month length; picking the current
     value returns the current value). Both host and phone use the same
     semantics; the phone mirrors it in `paramValue` because the client is a
     plain script.
   - Phone: the month wheel on a day question is wider so month names fit
     without clipping.
2. **Ordering drag handles**:
   - Host and phone ordering rows show a `☰` drag handle (`.quiz-player-ordering-handle`
     / `.quiz-ordering-handle`) instead of ↑ / ↓ buttons; rows are draggable
     (desktop drag-and-drop with a drop-target highlight; on the phone, drag
     the handle or press-and-hold the row to reorder by touch).
   - The whole row remains the drag source on the host; tapping a row no
     longer moves it to the end.

## Consequences

- Positive: fewer, clearer wheels (a century question has one century wheel);
  selecting a century/decade never resets the pick; ordering feels like
  dragging.
- Negative / costs: the phone mirrors the picker logic in plain JS and must be
  kept in sync with `quiz-model.js`.
- Invariants: pinned by `test/quiz-date-picker.test.ts` (column sets, range
  alignment, `datePickerPick`) and `test/quiz-ui.test.ts` (handles present, no
  move buttons).

## Alternatives considered

- **Keep the multi-column wheels but hide the coarse columns visually:**
  rejected — extra hidden state and still two ways to pick the same thing.
- **Keep ↑/↓ buttons next to drag handles:** rejected — the buttons took a
  lot of row width on phones and the user asked for drag only.
