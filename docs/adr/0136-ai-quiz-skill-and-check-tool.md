# ADR-0136: AI quiz authoring skill and check_quiz validation tool

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0095 (progressive-disclosure AI feature guide), ADR-0135 (quiz page type)

## Context

The built-in AI assistant had no bundled guidance for creating Quiz pages.
Unlike Slides, quizzes have a specific markdown convention (standalone `???`
answer delimiter, to-do answers with `[x]`/`[ ]`, hidden `quiz` settings
fences, single vs multiple answer rules and page settings), so the model could
guess wrong and produce pages that parse as empty or invalid quizzes.

There was also no AI-callable way to verify a created or edited quiz. The
editor preview has pattern checks, but the assistant could only re-read raw
markdown and re-implement the parser rules itself.

## Decision

- Add a built-in `quizzes` feature-guide topic in `electron/ai-feature-guide.js`
  (progressive disclosure, loaded through `read_feature_guide` in any mode).
  It documents quiz page creation and update, markdown question structure,
  prompt/media blocks, page and per-question settings, a complete example and
  the compact check workflow. The always-on feature index routes quiz requests
  to this guide, and Build mode prompts mention quizzes.
- Add a pure `checkQuizPage(pageData)` helper in `electron/renderer/quiz-model.js`
  that runs the shared `parseQuizPage` parser and returns `isQuiz`, `valid`,
  `ready`, `questionCount`, parsed settings, compact per-question results,
  `errors` and `warnings` (adding an empty prompt/media warning).
- Add a read-only `check_quiz` AI tool (`electron/ai-tools.js`, executed in
  `electron/renderer/features/ai-panel.ts`) that reads the page via the privacy-
  filtered page request and returns the helper result. It is allowed in Plan,
  Build and Web modes and never mutates the workspace. `create_page` and
  `update_page` descriptions point the model at the quizzes guide and
  `check_quiz`; `check_quiz` must be called after writing and repeat until the
  quiz has no errors or warnings.

## Consequences

- Positive: AI-created quizzes use the same format as the editor and host
  presentation, and the assistant can verify correctness with one read-only
  tool call instead of guessing parser rules.
- Negative / costs: the bundled guide and tool schema must be updated when the
  quiz format changes; checking adds an extra tool call on quiz authoring
  requests.
- Invariants: `check_quiz` is read-only, respects Private/excluded items via
  `aiRequest`, and uses the shared `parseQuizPage` rules rather than a
  duplicate validator. Tests pin the guide topic, tool allowlist and parser
  report.

## Alternatives considered

- **Put quiz syntax only in tool descriptions:** rejected — too long for
  always-on prompts and easy to truncate.
- **Let the assistant trust `read_page` output:** rejected — the assistant can
  miss delimiter, answer-count or settings errors; a deterministic parser check
  is more reliable.
- **Ask the user to run the editor preview pattern check:** rejected — the
  assistant should self-verify before claiming a quiz is ready.
