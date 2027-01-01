# ADR-0149: Question-type intro transition before each quiz question

- **Status:** accepted
- **Date:** 2026-12-31
- **Deciders:** Kasper / Baseless maintainers

## Context

When a quiz question opens on the host presentation or a phone, players get
the answer controls immediately and have to read the prompt and the
"one answer / multiple answers / closest number" instruction themselves. The
user asked for a short transition effect that shows *what type of question is
coming* — single answer, multiple answers or closest number — as an animated
card in the middle of the screen that animates in and out before the question
starts.

The room already has a pre-options window (`answerDelay` / video wait) where
options are withheld and the timer does not run yet; questions with no delay
open immediately.

## Decision

- **Room state:** `createQuizRoom` accepts `introMs` (the cue is off unless an
  explicit `introMs > 0` is passed; the server and the desktop local room pass
  `INTRO_DEFAULT_MS = 2200` when the page has `quiz_intro_animate` on and `0`
  when it is explicitly off). `quiz_intro_animate` is a quiz page property
  (default `true`, normalized as `settings.intro`), toggled in the preview via
  **Question intro animation**.
- **Cue is the first step of the question:** when a question opens with the
  cue on, the room sets `introUntil = at + introMs` and withholds the options
  (`optionsReady = false`, no `optionsAvailableAt`, no `startedAt`, no
  `deadlineAt`). At `introUntil` the room bumps the revision and calls
  `finishIntro`: a video wait still holds the options; otherwise the answer
  delay (if any) starts counting from the end of the intro and the question
  timer starts when the options open. The timer therefore never runs during
  the card and a full `timeLimit` applies after it. Host `skip-wait` /
  `video-done` end the intro and any wait immediately.
- **Payload:** `question.kind` exposes `"single" | "multiple" | "number"`, and
  `introUntil` is included in the room snapshot sent to host and phones.
- **UI:** host (`quiz-pages.ts`) and phone (`quiz.js`) render
  `quizIntroMeta(question)` — e.g. 🎯 **Closest number**, ✅ **Multiple
  answers**, ☝️ **Single answer** plus a one-line hint — in a centered overlay
  card (`quiz-intro-overlay` / `quiz-intro-card` on the host, `#quiz-intro` on
  the phone) that plays `quiz-intro-in` (scale/fade in, badge pop) and
  `quiz-intro-out` (scale up/fade out) over the last part of the cue. While
  the cue is active both screens hide the answer controls/options and show
  only the prompt behind a dimmed backdrop; they re-render when the cue ends.
  Reduced motion turns the animations off (the card still shows/hides).

## Consequences

- Positive: every question announces its type consistently on the big screen
  and on phones, with no new persisted format beyond one optional page
  property and no extra dependency; the timer starts with the question, never
  during the card.
- Negative / costs: the intro card is duplicated copy in the web client (which
  cannot import the renderer model); each question with the cue on takes
  ~2.2 s longer before answering unless the page disables it or the host skips
  the wait.
- Invariants: the question timer starts only when the intro finishes (and the
  answer delay / video wait is measured from there); `introUntil` is never
  reported as unanswered time; rooms created without `introMs` start questions
  immediately; `test/quiz-room.test.ts`, `test/quiz-web.test.ts`,
  `test/quiz-model.test.ts` and `test/quiz-ui.test.ts` pin the cue semantics,
  metadata and host/phone wiring.

## Alternatives considered

- Playing the intro inside the existing delay without shifting the timer
  (the first version): rejected — the cue was too short and the timer could
  run while the card was still on screen.
- Server-side blocking via a new `phase: "intro"`: rejected — every consumer
  (`start`, `tick`, auto-advance, rounds) would need to learn it; withholding
  the options + an `introUntil` timestamp on the question phase achieves the
  same and is already how the answer delay works.
