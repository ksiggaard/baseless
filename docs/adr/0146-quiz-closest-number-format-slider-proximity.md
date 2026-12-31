# ADR-0146: Closest-number question format, slider input and proximity scoring

## Status

Accepted

## Context

ADR-0144 added closest-number questions (`type: "number"`) with a numeric
target, unit, increment step and optional min/max. Players always saw the
locale-grouped number (`1,234`) and always used a ± stepper; scoring was
winner-takes-all (closest guess or tied closest get full points, everyone else
0). Authors wanted to control number formatting (for example disable thousand
separators for years or counts), offer a more graphical way to enter a guess,
and optionally reward guesses by how close they were rather than only the
winner.

## Decision

Extend the hidden `quiz` settings block for `type: "number"` questions with:

- `thousands` (boolean, default `true`): whether to group thousands with
  commas. `false` displays `1234` (years, counts, IDs). `formatGuessNumber`
  in `quiz-model.js` is the single formatter used by editor preview, host,
  phone and results; the phone client carries an identical small helper.
- `decimals` (0–6, optional, default `null` = automatic): fixed decimal
  places, e.g. `12.50`. Invalid values are ignored.
- `input`: `"stepper"` (default, unchanged: ± buttons + typed number) or
  `"slider"`: a big graphical range slider (`quiz-number-slider`) showing the
  formatted value, with end labels from `numberSliderRange(question)`. If
  `min`/`max` are missing the range is derived around the answer (or ± 20
  steps), so the slider always works. The typed input and ± buttons remain
  available alongside the slider for precision.
- `scoring`: `"closest"` (default, unchanged winner-takes-all) or
  `"proximity"`: the closest guess(es) still earn full `points`; every other
  player earns `round(points × closestDistance / distance)` (speed bonus
  scales the earned amount as before). If the closest distance is 0, others
  earn 0; tied non-winners use the same closest distance.

The public question payload and `numberResults` expose `thousands`,
`decimals`, `input` and `scoring`. The editor's number panel shows **Input
style**, **Thousand separators**, **Decimals** and **Scoring** selects; the
generic partial/all-or-nothing scoring select is hidden for number questions.

## Consequences

- Existing number questions keep today's behaviour (thousands separators on,
  stepper input, closest-wins-all scoring).
- `formatGuessNumber` and `numberSliderRange` are pure model helpers, covered
  by unit tests.
- Proximity scoring is computed inside `scoreNumberGuesses` from
  `question.scoring`, so room, host results and phone results stay consistent.
- AI guidance (`electron/ai-feature-guide.js`) and the in-app quiz guide
  describe the new settings.

## Alternatives considered

- Making `points × (1 − distance / maxDistance)` the proximity formula: it
  depends on the worst guess (a single wild guess changes everyone's points)
  and rewards nothing for being twice as close. The ratio-to-closest formula
  is scale-free and independent of outliers.
- Removing `min`/`max` for sliders: deriving a range around the target keeps
  quick authoring; explicit bounds still override it.
