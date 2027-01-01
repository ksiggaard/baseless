# ADR-0154: Memory quiz questions — show content for a countdown, then ask any question type

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0135 (quiz page type), ADR-0144/0146 (closest number), ADR-0151 (ordering/date types and settings dialogs)

## Context

Quizzes could ask single/multiple choice, closest-number, put-in-order and
pick-a-date questions, each with its prompt/media shown while it is answered.
There was no way to **show information first and then test attention to it**:
for example show a group photo for a few seconds, then ask "How many people
wore blue shirts?" or "How many people were smiling?" about it. Players on
phones currently see question prompts but not question media, and any "show
then ask" flow needs the show content on both the host screen and phones.

## Decision

- **New question type `memory`** (`"type": "memory"` in the hidden ```quiz
  block). Authoring markdown uses two `???` delimiters: blocks before the
  first `???` are the **show content** (image/video/audio/chart/text), blocks
  between the first and second `???` are the **question** (asked after the
  show), and answer to-dos after the second `???` are the options for a choice
  follow-up. A non-choice follow-up (`number`, `ordering`, `date`) needs only
  one `???`: show content, `???`, question, then the settings block.
- **`askType`** in the settings chooses what is asked: `single` (default),
  `multiple`, `number`, `ordering` or `date`. Everything about the follow-up
  reuses that question type's parsing, validation, scoring, host/phone
  rendering and results (via `quizAskType(question)` in `quiz-model.js` and
  `askTypeOf(q)` in `quiz-room.js`). Settings for the follow-up (`answer`,
  `items`, `precision`, `scoring`, …) live in the same `quiz` block.
- **`showTime`** (seconds, default 10, `DEFAULT_MEMORY_SHOW_TIME`): how long
  the show content stays on the host screen and phones. The room holds a
  `showUntil` state while the show runs: options are withheld, the question
  timer has not started, and every payload hides the answers/targets (the host
  screen is public until the question appears). When the show countdown ends
  (`tick`), the show ends and the normal answer-delay/video wait and timer
  begin. The host can reveal the question early with the **Show the question**
  button (host command `skip-show`), or by pressing Space/Enter as before.
- **Show content is rendered on phones too** (text, image, video, audio,
  chart) during the show phase; the question and answers appear on all
  screens after it.
- Editor: **Question type → Memory (show, then ask)**, with **Show time** and
  **Then ask** controls and a Memory section in **⚙ Question settings…**; the
  preview shows the show content and a countdown badge; the accordion badge and
  fuzzy preview label memory questions. Invalid questions report "memory
  question needs show content…", "…a question between the first and second
  ???" or "…a second ??? before its answer options".
- Docs: `docs/guide/docs/11-quiz.md` (Memory section), `docs/guide/docs/09-ai.md`,
  the AI feature guide `quizzes` skill (and the MCP shared guide JSON),
  `check_quiz` reports `askType`, `showTime`, show text/media, and the
  dev-workspace showcase quiz includes memory questions.

## Consequences

- Positive: attention/memory challenges are a first-class question type that
  reuses the existing scoring/UI for any follow-up question type; no data
  format break (new optional `type`/`askType`/`showTime` in the existing
  settings block); older clients ignore it.
- Negative / costs: two `???` delimiters in markdown is unusual (documented in
  the guide and AI guide); the phone now renders media during memory shows
  (the rest of the quiz still keeps question media on the host).
- Invariants: answers/targets are never present in state while `showUntil` is
  set; memory follow-ups keep their ask type's validation and scoring.

## Alternatives considered

- **Reuse `answerDelay` on every type with a separate "show" block list:** no
  place for a separate question prompt; rejected in favour of a real type.
- **Separate info card followed by a normal question:** an extra non-question
  item that does not know which question asks about it; rejected — the pair is
  modelled as one question so ordering/shuffling stays intact.
