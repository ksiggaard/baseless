# ADR-0145: Quiz round separators (round title cards, manual by default or timed)

- **Status:** accepted
- **Date:** 2026-12-31
- **Deciders:** Kasper (project owner)
- **Relates:** ADR-0135 (quiz page type and LAN play), ADR-0144 (closest-number questions)

## Context

A quiz is often split into rounds (warm-up, finale, bonus…) and hosts want a
slide-like title card with a break between rounds, deciding whether the next
round waits for a host action or resumes on its own after a few seconds.

## Decision

- A **round separator** is a question section (separated by `---` like a
  question) whose hidden ```quiz settings block contains `round` (the round
  name/title) and optional `roundTime` seconds (0/absent = manual). Its heading
  and other blocks form the round title/subtitle card shown on the host screen
  and phones.
  - Example: `## Round 1 — Warm-up` + a ```quiz block
    `{"round": "Round 1 — Warm-up", "roundTime": 0}`; a trailing `---` then
    starts the first question of the round.
- `electron/renderer/quiz-model.js`:
  - `isRoundSettings(block)` detects a round settings block.
  - `parseQuizPage` separates round groups from questions and returns
    `rounds` (`{id, title, subtitle, timeLimit, manual, backgroundImage,
    backgroundDim, icon, media, questionIndex}`); the first question after a
    separator carries `roundStart` (`title`, `subtitle`, `timeLimit`,
    `backgroundImage`, `backgroundDim`, `icon`, `media`) and every question
    carries `round` (its round name). `icon` (emoji or `material:<name>`,
    default 🎬) and `backgroundImage` + `backgroundDim` (0–100) are stored in
    the round settings block and editable from the round preview panel.
  - `insertRoundSeparator(blocks, title, {beforeIndex, afterIndex, roundTime,
    backgroundImage})` inserts a heading + round settings block + `---`;
    `updateRoundSettings(blocks, questionIndex, patch)` edits the round
    preceding a question (clearing `round` removes the separator).
  - `checkQuizPage` reports `rounds` and each question's `round`.
- `electron/web-server/quiz-room.js` adds a **`round` phase**: `openQuestion`
  entering a question with `roundStart` stops on the round card first
  (`roundAutoResumeAt = roundTime > 0 ? at + roundTime*1000 : null`). The host
  resumes with `hostCommand("next")` / `"round-done"` (pressing Space/Enter or
  the Start button); a timed round auto-resumes on `tick`. State exposes
  `round` (`title`, `subtitle`, `timeLimit`, `manual`, `media`, `autoResumeAt`)
  and `roundAutoResumeAt`; no question timer runs until the round resumes.
- UI: host player shows a round title card (🎬, title, subtitle/media, timed
  countdown + Start button); phones show a matching round card with countdown
  when timed; single-player works the same; the editor adds **+ Round
  separator**, round sections (badge, manual/timed) in the accordion, and
  Round title / Resume after fields in the question preview; the fuzzy preview
  shows a round card before the first question; AI quiz guide and in-app quiz
  guide document the syntax.

## Consequences

- Positive: hosts can break quizzes into themed rounds with a slide-like card
  and choose manual (default) or timed auto-resume; rounds are plain markdown
  content and editable/reorderable/deletable like questions.
- Negative / costs: a round separator is a group in `splitQuestions`; editor
  and preview code maps group indexes to question indexes (rounds are not
  counted as questions). A round applies to the questions that follow until the
  next round separator/end.
- Invariants: manual rounds never auto-resume (`roundAutoResumeAt` null);
  timed rounds resume at `at + roundTime`; question timer starts only after the
  round resumes.

## Alternatives considered

- **A separate page property or global list of rounds:** rejected — inline
  sections keep rounds in the page content, editable with the normal editor.
- **A divider-style inline block:** rejected — a section with heading,
  subtitle/media and settings behaves like a question for reorder/delete and
  keeps the hidden settings away from visible content.
