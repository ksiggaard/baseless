# ADR-0144: Closest-number quiz question type with configurable increments

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner)
- **Relates:** ADR-0135 (quiz page type and LAN play), ADR-0137/0139 (quiz UX)

## Context

Quiz questions only supported multiple-choice answers (one or several correct
options). A common, playful quiz format is "get closest to a number" — guess a
year, a price, a percentage or a count — where the closest guess wins.

The question editor should decide the number's presentation: the target, an
optional unit suffix (`%`, `$`, `km`), the increment step for the +/− controls,
and optional min/max bounds.

## Decision

- Add a third question `type: "number"` stored entirely in the hidden ```quiz
  JSON settings block: `answer` (numeric target, required), `unit` (optional
  suffix), `step` (increment, default 1, must be > 0), `min` and `max`
  (optional bounds). Number questions do not use `???` or answer to-dos
  (a stray answer option is an error; a missing delimiter is not warned).
- `electron/renderer/quiz-model.js`:
  - `normalizeQuizQuestionSettings` accepts the number fields.
  - `parseQuizQuestion` validates the target, min ≤ max and step, exposes
    `answer`, `unit`, `step`, `min`, `max` on the question, and sets
    `options: []`.
  - `quizAnswerExpectation` returns `{ kind: "number", badge: "Closest guess" }`.
  - New pure `scoreNumberGuesses(question, guesses, pageSettings, ratio,
    perGuess)` ranks guesses by absolute distance: the closest guess(es) win
    the full `points` (ties share the win), everyone else gets 0. The speed
    bonus scales the winner's points per guess using that player's answer time.
  - `checkQuizPage` reports the number fields per question.
- `electron/web-server/quiz-room.js`:
  - `submitAnswer` accepts a numeric value (`[value]`) for number questions,
    stores the guess, and locks when everyone has guessed.
  - Scoring runs on lock (`scoreOpenNumberQuestion`): closest wins, distance
    recorded, points awarded.
  - While the question is open the target (`answer`) is hidden from players;
    on results the state exposes `question.answer`, `numberResults`
    (`target`, `unit`, `step`, `winnerIds`, `results` with each player's
    `value`/`distance`/`winner`/`points`), and per-player `guess`/`distance`.
  - A repeated identical number guess after lock is an idempotent duplicate;
    other late answers are rejected as before.
- `/api/quiz/answer` accepts `{ questionId, value }` for number questions.
- Playful presentation:
  - Editor (`quiz-pages.ts`): **Question type → Closest number** select plus
    target/unit/step/min/max fields; preview shows a 🎯 summary; accordion
    badge reads "Closest guess" and hides the Answers UI in favour of a hint.
  - Host player: a big bouncing number card with "Closest guess wins 🎯",
    increment buttons / typed input in single-player mode, and a results
    screen showing the revealed target, winner line, a distance meter bar and
    "off by N" per player. Single-player keyboard: ↑/↓/+/− adjust the guess,
    Enter locks it.
  - Phone client (`web-client/quiz.js`): big number display with ± increment
    buttons (labelled with the step and unit), a numeric input, a playful
    "Lock in my guess" button, and a results section showing the target and
    each player's distance.
- Docs: AI quizzes guide topic + in-app `11-quiz.md` + release notes update.

## Consequences

- Positive: hosts can create "guess the year/price/percentage" questions and
  tune the number granularity with step/min/max; the closest guess wins, ties
  share the win; phones/host/single-player share the same room logic.
- Negative / costs: only one numeric target per question, no tolerance-based
  partial credit (closest takes the prize), and scoring happens at lock time
  so guesses are not scored incrementally.
- Invariants: target hidden while the question is open; closest (and tied
  closest) win full points; non-closest earn 0; step defaults to 1; number
  questions need no `???` delimiter or answer options.

## Alternatives considered

- **Reuse multiple-choice options as number buckets:** rejected — not a guess,
  and per-player closest ranking would not work.
- **Award partial points by distance:** rejected for now — the question promise
  is "the closest gets the prize"; the distance meter gives the close-call
  drama without diluting points.
- **Store the target in the prompt Markdown:** rejected — the target must not
  be visible to players; the hidden `quiz` settings block keeps it private.
