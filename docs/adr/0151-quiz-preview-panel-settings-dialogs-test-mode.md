# ADR-0151: Quiz editing — preview-only side panel, settings dialogs, test mode with simulated players

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner)
- **Relates:** ADR-0135 (quiz page type), ADR-0139 (per-question settings), ADR-0144/0146 (closest number), ADR-0150 (presentation polish)

## Context

Quiz editing put every quiz-wide and per-question setting inline in the side
panel next to the question preview. Most of those settings are chosen once
and never touched again while authoring questions, yet they stayed visible,
pushed the preview below the fold and forced scrolling on most screens.
Testing a question meant playing the quiz from the beginning (or at least
single-player play from the focused question) and there was no way to try a
quiz with more than one player.

Two new question types were requested: rearranging items into the right
order, and picking a date on a timeline with a chosen precision.

## Decision

- **Side panel is a preview.** The right-hand panel shows the focused
  question/round preview, pattern checks, a one-line settings summary
  (`🔊 · 20s · partial · auto-advance`) and a **⚙ Quiz settings** button. All
  quiz-wide settings (sound, intro animation, speed bonus, auto-advance and
  seconds, default timer/delay/scoring, shuffle questions/answers, background)
  moved to `openQuizSettingsDialog` (`.quiz-settings-dialog`).
- **Per-question settings dialog.** `openQuestionSettingsDialog` holds timer,
  options delay, points, scoring, YouTube video start/end, ordering items,
  date precision/answer/range and the per-question background. The focused
  preview keeps only the **Question type** select (a per-question decision
  made while authoring) and a **⚙ Question settings…** button. Round
  separators keep a preview plus **⚙ Round settings…**
  (`openRoundSettingsDialog`). Dialogs close with **Done** or Escape; editing
  a field re-renders the dialog in place.
- **Test mode.** `openQuizPlayer(..., { testMode: true })` creates a local
  (non-LAN) room with `testMode: true`: the lobby starts with simulated
  players (Ada, Grace), and the host exposes `addSimulatedPlayer`,
  `markSimulated` and `simulatedAnswer(playerId, at, explicit?)` which submits
  through the normal `submitAnswer` path (heuristic answers, or explicit
  option ids / item order / date strings). A **🧪 Test mode** bar in the
  overlay has **Simulate all answers**, **Wrong answers**, **+ Simulated
  player** and **Test this question again**. Preview header buttons: **Test
  from here** opens test mode at the focused question (`startIndex`, no round
  card replay) and **Test quiz** runs the whole quiz. Single-player play is
  unchanged (`localOnly: true`, one "You" player).
- **Ordering questions** (`type: "ordering"`, ADR-0151): items listed in the
  correct order in the hidden `quiz` block `items` (falls back to bullet/
  numbered/heading prompt blocks); questions open with the items shuffled.
  Scoring default `exact` (only the exact order earns points) or `partial`
  (`points × items in the correct position / total items`).
- **Date questions** (`type: "date"`, ADR-0151): `precision` (century,
  decade, year, month, day), `answer` (date string or number; century targets
  the middle of the century), optional `min`/`max` timeline range (derived
  around the answer when omitted), `scoring` `proximity` (default:
  `points × ½ / (1 + distance / tolerance)`, tolerance = half a precision
  unit, exact = full) or `closest` (closest date(s) take all points).
- Editor, host presenter, single-player keyboard, phone client, fuzzy preview,
  accordion notes, AI feature guide and `docs/guide/docs/11-quiz.md` all cover
  the new types and dialogs.

## Consequences

- Positive: the side panel is short and scroll-free on typical screens; the
  preview is the focus while authoring; settings are editable in one roomy
  dialog; any question can be tested without starting the quiz; test mode
  exercises multi-player scoring, speed bonus, proximity and the podium using
  the real room logic.
- Negative / costs: two clicks to reach a setting (button + dialog); test mode
  is a local room only (never LAN-shared); ordering scoring is computed at
  lock time (like number and date).
- Invariants: a normal room has `testMode: false` and no simulated players;
  simulated players are flagged in `hostState().players`; correct order and
  date target stay hidden while the question is open; ordering items are
  always shuffled so the display order is neither the correct order nor its
  reverse; a date answer stored at a finer precision is snapped to the
  question's precision when scored.

## Alternatives considered

- **Fold settings into another `<details>` block:** rejected — collapsing
  hides them but does not make them comfortable to edit on a small panel.
- **Background LAN "bot" players for testing:** rejected — needs the web
  server running and a second client; a local in-room simulated player reuses
  the room API and works offline.
- **Auto-locking when simulated players all answer:** rejected — the host
  decides when to reveal so they can watch a question before locking.
