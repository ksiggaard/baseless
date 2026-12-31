# ADR-0147: Quiz presenter fit card, prompt paragraph split and short number wording

## Status

Accepted

## Context

The quiz host presentation card was sized with viewport-based caps and inner
`overflow: auto` boxes for long prompts/options. On real quizzes that produced
scroll fields inside both the question and the answer list instead of content
adapting to the space available. The question prompt was also rendered as one
headline, so a paragraph added below the question in the editor came out in the
same giant type as the headline on the host (the editor shows it as body text).
Closest-number questions showed a long technical line under the number
("Closer = more points! Increments of 1 · range …") and a "type on your phone"
hint, which read as clutter on a presentation screen. The phone join screen only
offered a fixed set of 64 emojis, unlike the desktop page-icon picker which
searches all emoji. Finally the **Skip wait** button during the pre-options
answer delay sent `video-done`, which the room ignored unless a video was
pending.

## Decision

- **Presenter fit card:** question and lobby cards wrap their content in a
  `.quiz-player-fit` size container (`container: quizcard / size`). Sizes are
  expressed in container query units (`cqi`/`cqh`) instead of viewport units,
  media takes the leftover height (`flex: 1 1 0`), and the options grid picks
  its columns via `@container quizcard (max-width: 720px)`. There are no scroll
  boxes inside the card.
- **Prompt split:** `splitPromptBlocks(blocks)` returns the first prompt block
  as the headline (`lead`) and the following blocks as paragraphs (`rest`). The
  quiz room sends `promptParts` in the public question payload so host and
  phone style them identically (headline `h1`, following blocks as
  `.quiz-player-prompt-paragraph`); the phone falls back to splitting
  `promptText` newlines.
- **Short number wording:** number questions show **"Guess the number."**
  (`quizAnswerExpectation`) and the phone hint `numberGuessHint` is "Guess the
  number!" (or "Guess the number — closer earns more points!" for proximity
  scoring). The host keeps only the short kicker/instruction, the big number
  and the range ends for a slider. The slider value is an editable number
  field that follows the slider, and slider mode hides the ± stepper buttons.
- **Skip wait:** new room command `skip-wait` reveals options now and starts
  the timer from that moment; `video-done` remains the video-ended signal.
- **All-emoji phone picker:** `/quiz-emojis.json` serves the same
  `EMOJI_KEYWORDS` data as the desktop page-icon picker; the phone join screen
  shows the curated list first and filters every emoji by keyword search. The
  quiz round icon keeps using `openBulkIconPicker`.

## Consequences

- Host screens at any window size fit the card without inner scrolling;
  container-query tests pin the fit rules and the prompt split.
- Existing quizzes gain the shortened number instruction and prompt paragraph
  styling without data changes.
- The phone client adds one JSON request when the player searches emoji.

## Alternatives considered

- Viewport `vh` caps or `transform: scale()` of the card: caps still overflow
  and scale blurs text and breaks event targeting; container query units
  respond to the card's actual space.
- Only splitting on `\n` in `promptText`: the host would mis-style prompts
  whose first block is a paragraph containing line breaks; `promptParts`
  carries the editor's block structure.
