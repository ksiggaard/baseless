# ADR-0161: Quiz date questions use an animated calendar scroll-wheel picker; single-answer questions auto-submit

- **Status:** accepted (date-picker columns and ordering drag handles amended by ADR-0168)
- **Date:** 2027-01-01
- **Deciders:** Baseless maintainers

## Context

- **Date questions** were rendered as a slider + text field + −/+ buttons,
  visually almost the same as the closest-number question. It was hard to
  use on touch (sliders are fiddly with 100+ year ranges and month/day were
  stored as fractional years), and nothing felt like picking a calendar
  date. Players with a month or day question couldn't tell which actual day
  they had chosen.
- **Single-answer** questions required a pick plus a separate submit button
  (or Enter) on the phone and host, even though exactly one option can be
  chosen — an extra step with no decision in it.

## Decision

1. **Date picker (`datePickerState` / `datePickerStep` in
   `electron/renderer/quiz-model.js`)** — the single source of behaviour for
   both the phone (`electron/web-client/quiz.js`, mirrored helpers because
   the phone client is a plain script) and the host
   (`electron/renderer/features/quiz-pages.ts`):
   - Columns per precision unit (amended by ADR-0168: a century or decade
     question shows **one** wheel — `century` or `decade` only — and year,
     month and day questions show `year`, (`month`), (`day`)). Years are
     limited to the timeline range; decade/century bounds align down to the
     grid so the last unit offered is the one containing the range end.
     Picking a value in a wheel keeps the rest of the pick (`datePickerPick`).
   - Calendar-aware stepping for month and day (real month lengths, leap
     years, year rollover), clamping to the range. Day/month picks are
     canonical strings (`1969-07-20`, `1969-07`); decade/century are `1960s`
     style. Scoring/validation code is unchanged (`parseDateAnswer` still
     resolves those strings).
   - A large **live readout** (`July 20, 1969`, `1960s`, weekday for days)
     always shows the exact date/number being picked. Result screens show
     the human summary next to the canonical target.
   - Phone: iOS-style scroll wheels with pointer/touch drag, fling and
     snap-to-row, tap-a-row, mouse wheel and `↑/↓/Home/End` keys, rubber-band
     beyond the ends, a soft tick (WebAudio, respects the quiz sound toggle)
     and a short `navigator.vibrate` buzz on each row change, plus a
     springy readout animation. Reduced-motion rules still disable
     animation/transition globally. `− / + 1 <unit>` buttons remain.
   - Host: the same wheel columns rendered for the local player; the offline
     presenter gets `◀ / ▶` buttons to step the pick; phone players are told
     to pick in the calendar wheels on their phone.
2. **Single-answer auto-submit**:
   - Phone: tapping an option selects it and immediately `POST`s the answer
     (`submitAnswer`), with no submit button; a hint replaces it. Multiple
     answer still uses **Submit answers**.
   - Host single-player / host-local player: clicking (or pressing A–H) a
     single-answer option calls `submitLocalAnswer()` immediately; no
     submit button. Multiple-answer keeps **Submit answer** / Enter.
   - Room (`electron/web-server/quiz-room.js`): when a single-answer question
     receives an answer from a non-simulated player, the room locks at once
     (`phase → results`). Rooms with simulated players (test mode) still
     collect answers until the host locks, so test mode can drive a run.
     Multiple-answer, number, ordering and date questions are unchanged.
   - Because the room locks on the first answer, late answers from slower
     players are rejected (409) like any already-closed question. That is
     the intended semantics of "picking submits the answer".

## Consequences

- More fun, touch-friendly date picking with an unambiguous readout; host
  and phone look identical for date questions and clearly differ from the
  number pad/slider.
- Single-answer rounds resolve on the first pick; points go to the fastest
  picker (speed bonus already existed). A player who taps the wrong option
  cannot un-tap; that is the deliberate cost of auto-submit.
- Invariants pinned by tests: `test/quiz-date-picker.test.ts` (stepping,
  column order/values, clamping, room auto-submit, LAN auto-reveal, wiring),
  updated `test/quiz-room.test.ts` / `test/quiz-web.test.ts` (single-answer
  locks immediately; multi-answer / distribution tests use multiple-answer
  questions), `test/quiz-ui.test.ts` (wheel picker wired in host/phone CSS).

## Alternatives considered

- Keep the range slider and style it differently: rejected — still fiddly
  for month/day and not calendar-like.
- A full month grid calendar plus separate year/decade navigation: rejected
  for v1 — the wheel columns carry all five precisions uniformly and work
  with large ranges (years 1–2100) and touch flings.
- Two-step single-answer (pick, then confirm): rejected — the user asked for
  picking to submit automatically.
- Auto-lock on the first answer only when every player is a human but keep
  waiting for others in LAN rooms: rejected — "picking an answer should auto
  submit the answer" should not slow the round down; the speed bonus and
  room lock already model racing to answer.
