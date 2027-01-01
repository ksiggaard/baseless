# ADR-0150: Quiz presentation polish — two-column lobby, emoji button, answer summary, podium celebration, number fixes

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Casper / Baseless maintainers
- **Supersedes (partly):** ADR-0137 (scoreboard-only results screen)

## Context

After walking through a full quiz on the host and phones, reviewers found:

- The host **Present** lobby was one dense column of small hints with a generic
  "Get ready!" heading — the quiz name was not prominent and the QR code,
  join URL, passcode, network info and roster all competed for space.
- On the phone join screen the emoji grid and search field were always
  expanded, taking over the form.
- When a question ended the results screen was a scoreboard only: you could
  not see what the right answer was, how the answers were distributed, or who
  picked what.
- Number-guess questions were broken in places: the phone stepper showed a
  blank number (the value display is a `<div>` and `sync()` assigned `.value`
  instead of text), the host slider rendered a stray extra number input, the
  phone's compact slider layout class stuck around on later screens, and a
  host that was not playing as a player showed a meaningless "0" guess panel.
- The finished screen congratulated the winner but did not celebrate the
  podium.

## Decision

- **Host lobby** is a two-column grid (`quiz-lobby-grid`): left column has the
  big quiz title (`quiz-lobby-title`, the page title), the join URL, the
  passcode, a compact "same network" line, and the **Players in** roster
  (count + chips). Right column holds the QR code and a "Scan to join"
  caption. Low-value hints (the "N questions · sound on/off" line, the long
  scan/enter sentence) are dropped from the lobby; firewall allow/diagnostics
  only show when relevant.
- **Phone join emoji** is a single button (`quiz-emoji-btn`, showing the
  selected emoji) that opens a bottom-sheet dialog (`quiz-emoji-picker`) with
  the search field and the full emoji grid; choosing one closes the sheet.
- **Question summary**: the room adds `questionSummary` to the results payload
  (`kind: "options"` with `correctIds` and per-option `count` + `players`
  entries `{id, name, color, emoji}`; `kind: "number"` with the target and
  guesses). The host shows a summary card beside the scoreboard
  (`quiz-results-grid`); phones show a compact version above the scoreboard.
- **Number fixes**: the phone stepper writes the guess with `textContent`
  (`renderValue()`), the host only renders the extra stepper input in stepper
  mode, the phone clears `quiz-slider-view` outside slider questions, and a
  host that is not a player shows a "Guess the number on your phone" panel
  instead of a "0" value.
- **Podium**: the finished screen reveals the top three one by one (3rd place,
  2nd place, then the winner with a crown and confetti) and then reveals the
  rest of the players with their points. Reduced motion shows everything at
  once; timers are tracked in `timers` so closing cleans them up.

## Consequences

- Positive: the room's code is more legible at a glance, the phones have a
  calmer join form, the results teach what was right, number questions work
  in both modes, and the finish is a celebration.
- Negative / costs: the lobby layout changes the DOM the existing tests rely
  on (updated), the results screen is no longer "scoreboard-only" (ADR-0137's
  scoreboard-only rule is superseded by the summary card), and the podium
  timers add a few seconds before the full standings appear.
- Invariants: `questionSummary` is present only when results are revealed;
  player payloads still never include the correct flags before reveal (the
  summary is only added on reveal); the podium order is 3rd → 2nd → winner
  then the rest. `test/quiz-room.test.ts`, `test/quiz-ui.test.ts` pin these.

## Alternatives considered

- Keeping the lobby single-column and just enlarging the title: rejected —
  reviewers explicitly asked for QR on the right and more room for content.
- A modal emoji dialog with its own route: rejected — a lightweight sheet on
  the existing join page avoids navigation.
- Showing the winner immediately on the finished screen: rejected — the
  reviewer asked for a sports-style one-by-one introduction.
