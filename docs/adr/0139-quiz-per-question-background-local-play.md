# ADR-0139: Per-question backgrounds, Musikquiz video sample and local single-player mode

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0135 (quiz page type), ADR-0138 (quiz background and transition polish)

## Context

Quiz backgrounds were page-wide only, the sample Musikquiz lacked a video
question, and Present always depended on LAN sharing/phones even when one
person wanted to run a quiz locally. Local play needed clickable answer options
and the same scoring/scoreboard behavior.

## Decision

- Add per-question `backgroundImage` in the hidden `quiz` settings block and
  preview question settings (choose/change/clear via Media library). Parsed
  questions resolve an effective `backgroundImage` override or fall back to the
  page `quiz_background`; room public question state includes the active path;
  `hasMediaPath` authorizes page and question background assets for phone
  media delivery. Host and phone apply the active question background and fall
  back to the quiz background for lobby/finished states.
- Add a video question to the bundled sample `Musikquiz 2022–2026` using an
  embedded YouTube link with a five-second `answerDelay` so players watch the
  host video before choices open.
- Add **Single player** actions to the quiz preview and locked view. They call
  `openQuizPlayer(..., { localOnly: true })`, skip LAN/web-server setup, create
  a local `createQuizRoom` with a synthetic `local` player named `You`, render
  clickable answer buttons with selection state, submit answers through the
  same room state machine/scoring path, and advance through the same scoreboard
  and final screens with total score and congratulations.

## Consequences

- Positive: hosts can theme individual questions, sample content demonstrates
  video + delay, and quizzes work fully offline on one screen with scoring.
- Negative / costs: per-question backgrounds add one more asset reference to
  authorize; single-player options are host-screen buttons rather than phone
  touch cards.
- Invariants: LAN Mode remains default Present behavior; single-player never
  starts sharing; all scoring still comes from the shared quiz room scorer and
  quiz room state remains ephemeral.

## Alternatives considered

- **Separate single-player renderer:** rejected — duplicating question render,
  timer, scoreboard and final UI would drift; reusing the host player with a
  local room keeps one presentation path.
- **Require phones for Present:** rejected; local projection/one-device play is
  a useful default.
