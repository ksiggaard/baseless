# ADR-0138: Quiz privacy, background, sound and transition polish

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0135 (quiz page type), ADR-0137 (quiz presentation clarity)

## Context

Further quiz playtesting requested four refinements: phones should not reveal
the question text/media while the host presents it, the crown emoji should not
be selectable as a player avatar because crowns mark leaders, the synthesized
sound effects felt harsh, a dimmed quiz background image should be selectable,
and the auto-advance countdown between questions should read as a bottom
progress bar.

## Decision

- Phone question and delay screens hide prompt text and media, showing only
  the question number, one-answer/multiple-answer expectation, timer and answer
  controls; the host screen remains the source for prompts and media.
- Remove `👑` from the phone emoji choices; leader crowns remain presentational
  only. Redesign the six CC0 WAV effects (`start`, `submit`, `correct`, `wrong`,
  `timeup`, `results`) with softer layered bell/marimba/pad synthesis, gentle
  envelopes and light echo.
- Add page property `quiz_background` (normalized as `settings.backgroundImage`
  and passed in room settings). The quiz settings panel chooses an image via
  the Media library or upload and can remove it; host and phone apply the image
  with theme-coloured dimming layers (`quiz-has-background`).
- Host and phone results screens display a fixed bottom progress bar while
  auto-advance is active, shrinking as `autoAdvanceAt` approaches.

## Consequences

- Positive: answers-only phone screens match live quiz play, leaders remain
  visually distinct, backgrounds are readable in dark/light themes, and the
  auto-advance wait has a clear visual countdown. Sounds are less abrasive.
- Negative / costs: phones no longer offer standalone media playback during a
  question; the quiz background adds one authenticated image request per phone.
- Invariants: quiz runtime state stays ephemeral; phone screens never expose
  prompt media during an open question; leaderboard countdown derives from
  `state.autoAdvanceAt` and respects the configured seconds.

## Alternatives considered

- **Keep media on phones:** rejected for live play; the host screen is the
  shared focal point and mobile answer controls stay fast and uncluttered.
- **Use a stock sound library:** rejected; synthesized CC0 assets avoid
  licensing/dependency overhead while allowing a softer tonal palette.
