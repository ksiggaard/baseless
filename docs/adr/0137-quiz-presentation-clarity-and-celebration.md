# ADR-0137: Quiz presentation clarity, scoreboard-only results and celebration

- **Status:** accepted (the scoreboard-only results screen is superseded by ADR-0150, which adds the question summary beside the scoreboard)
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0135 (quiz page type and live LAN play), ADR-0136 (AI quiz authoring)

## Context

Quiz playtesting showed presentation and clarity gaps: answer expectation
(single vs multiple vs no correct answer marked) was easy to miss, inline
Markdown such as `**bold**` showed raw stars in prompts, question results and
the scoreboard shared one screen, phone join screens did not name the quiz,
emojis were small, leaders had no visual distinction, and the final screen did
not celebrate the winner.

## Decision

- Add pure `quizAnswerExpectation` and `renderQuizPromptHtml` helpers in
  `electron/renderer/quiz-model.js`. The editor shows explicit single/multiple/
  no-correct-answer badges and hints; host and phone question screens state
  **One answer expected** or **Multiple answers expected** with a matching
  instruction. Prompt text (and option text) renders safe inline Markdown
  (bold, italic, code, strikethrough, safe links) on the preview, host and
  phone clients; raw HTML is escaped.
- Host results phase renders **only** the animated scoreboard (plus controls
  and auto-advance text), not the question prompt, media or answer options.
  Phone results likewise show a compact scoreboard card without the question.
- The phone join screen receives the quiz title from `/api/quiz/join-info` and
  shows it prominently in the page heading, top bar and document title.
- Larger emoji buttons/leaderboard emojis; all players tied for the top score
  (or rank 1 when no points are scored) get a crown above their emoji on
  scoreboards, leaderboards and final standings.
- Final host and phone screens congratulate the winner or tied winners; the
  host/phone render a lightweight DOM/CSS confetti effect on the final screen,
  skipped under `prefers-reduced-motion`.

## Consequences

- Positive: game state is unambiguous at authoring and play time; Markdown
  prompts look as authored; results screens stay focused on standings; winners
  and leaders are visually celebrated.
- Negative / costs: the phone client and host renderer each carry a small safe
  inline-Markdown renderer (kept aligned by tests); confetti is extra DOM work
  only on the final screen and respects reduced motion.
- Invariants: inline Markdown rendering never injects raw HTML or unsafe links;
  answer text remains plain text by model contract; results never show the
  question prompt/media; quiz runtime state remains ephemeral.

## Alternatives considered

- **Keep question and scoreboard on results screen:** rejected — crowds the
  single-screen scoreboard moment and splits attention.
- **Use a confetti library:** rejected — unnecessary dependency; deterministic
  DOM/CSS pieces are enough and easy to disable for reduced motion.
- **Show raw Markdown stars:** rejected — confusing for players; safe inline
  rendering matches the rest of Baseless.
