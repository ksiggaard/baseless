# ADR-0142: Launch linked quizzes from the slides presentation without leaving presentation mode

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner)
- **Relates:** ADR-0122 (slides second screen presenter view), ADR-0135 (quiz page type and LAN play)

## Context

Presenters often link a Quiz page from a slide (for example a warm-up question
or a team round). Previously, opening that quiz page meant exiting the fullscreen
slides presentation, finding the quiz, and re-entering presentation mode for
the slides, losing the slide position and fullscreen flow.

The sidebar/library elements returned by the core did not include page type
metadata, so the slides player could not tell whether a referenced `[[...]]`
page link pointed at a Quiz page without fetching the page.

## Decision

- Include `page_type` from page frontmatter properties in sidebar element
  payloads (`core/src/create/browse.rs`). Library elements already carry
  properties, so slide link targets can be recognized as quizzes.
- Render **Button blocks** (fenced ```button configs) inside slide content as
  real launch buttons (`slide-launch-button`). A Button whose `open` action
  targets a page with `page_type: quiz` starts that quiz in place via
  `openQuizPlayerFromSlide` during presentation. Generic non-quiz buttons are
  rendered but only quiz targets launch the in-slide quiz player.
- A `pagelink` block (`[[Quiz page]]`) whose target is a quiz also gets an
  in-card **Start quiz** button (`slide-quiz-launch-btn`).
- Do **not** add an automatic Quiz button to the slides control bar; the slide
  content itself carries the launch affordance.
- Add `openQuizPlayerFromSlide(quizId)` in `electron/renderer/features/slides-pages.ts`.
  It fetches the quiz page, marks the slides overlay `quiz-active` (hidden from
  interaction), opens the normal quiz player (`openQuizPlayer`) on top with
  `quiz-over-slides` / `quiz-from-slide` classes and `returnToSlide` callbacks,
  and returns to the same slide (same slide/step state) when the quiz closes.
- `openQuizPlayer` accepts `{ fromSlide, returnToSlide }`, calls
  `returnToSlide.activate()` if provided, and invokes `returnToSlide.resume()`
  from its `cleanup()` so closing via Close/Esc returns to the slide. It returns
  a close handle for the slides player to close an open quiz when the slides
  presentation exits.
- The quiz overlay stacks above the slides overlay (`z-index: 980 > 420`) and
  animates in; the normal standalone quiz player behavior is unchanged.

## Consequences

- Positive: presenters can start a LAN quiz or single-player quiz mid-slide-show
  and return to the exact slide without leaving presentation mode.
- Negative / costs: quiz rendering state (answer overlay, LAN room setup)
  costs a page fetch and starts the normal quiz flow; the underlying slides
  remain mounted while the quiz is open.
- Invariants: no quiz change is required on the slide beyond linking a Quiz
  page; closing a quiz always resumes the slides presentation on the same slide.

## Alternatives considered

- **Open the quiz page in the editor and start presentation from there:**
  rejected — loses fullscreen presentation flow and slide position.
- **Embed the quiz player inside the slide canvas:** rejected — quiz
  presentations need the full viewport and their own keyboard/shortcut handling.
