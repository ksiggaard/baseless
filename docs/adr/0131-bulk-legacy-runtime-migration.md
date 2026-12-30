# ADR-0131: Bulk legacy runtime migration slice with an explicit `any` boundary

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner), implementation agent

## Context

ADR-0130 calls for focused feature slices with explicit context interfaces.
After 43 slices, `electron/renderer/app.js` still held ~8,500 lines of tightly
coupled legacy runtime code (state navigation, loading/saving, table/database
views, block model, view layouts/settings, properties panel and table resize)
whose functions freely reference each other and shared feature wiring. Moving
that remainder one small slice at a time kept leaving a large monolith above
the target bootstrap size, and the remaining clusters were heavily circular.

At the same time, `tsconfig.json` is a strict type gate for every file under
`electron/renderer/features/**/*.ts`, and many source-inspecting tests assert
on the original JS code text of the runtime.

## Decision

- Move the remaining legacy runtime code into one cohesive migration module,
  `electron/renderer/features/app-runtime.ts`, exposed through
  `createAppRuntimeFeature(ctx)`, leaving `app.js` as a ~900-line bootstrap and
  feature-wiring shell.
- The migration is behavior-preserving: legacy functions, comments and control
  flow are moved unchanged except for mechanical TypeScript parameter/variable
  annotations (`any`) and a handful of casts/optional defaults needed to pass
  strict `tsc`. `createAppRuntimeFeature(ctx: any)` is the temporary boundary;
  no `@ts-nocheck` is allowed.
- This module is a migration exception, not a pattern for new work. New feature
  logic must go in focused typed modules, and future edits to a cluster inside
  `app-runtime.ts` should extract that cluster into its own typed slice and
  replace its `any` boundary incrementally.
- `test/renderer-source.ts` reads `app-runtime.ts` with only the synthesized
  type annotations stripped (preserving original JS comments/formatting) so
  existing source/wiring assertions remain meaningful; compiled feature JS is
  built with `charset: "utf8"` so generated output keeps literal glyphs.

## Consequences

- Positive: `app.js` reaches bootstrap size immediately while strict `tsc`
  still checks the entire extracted runtime; runtime behavior and source tests
  stay intact; future slices can split `app-runtime.ts` around real
  responsibilities without racing to reduce the monolith.
- Negative / costs: `app-runtime.ts` is a large legacy module and uses many
  explicit `any` annotations, so it does not yet have ADR-0130's narrow
  interface guarantees. Splitting it is follow-up work, driven by future
  changes rather than a big-bang rewrite.
- Invariants: `tsc --noEmit` remains strict and green; no `@ts-nocheck`;
  generated `features/*.js` stays ignored; source tests read the combined
  renderer source; app.js must keep shrinking/serving only as bootstrap/wiring.

## Alternatives considered

- **Keep extracting small slices until below 2,500 lines:** safest for review
  granularity, but left heavy circular clusters and a long sequence of
  mechanical commits; the remaining code is interlocked enough that splitting
  it from `app.js` still requires one broad migration boundary.
- **Move the remainder to plain JS or use `@ts-nocheck`:** faster, but violates
  ADR-0130 and weakens the type gate.
- **Full typed redesign of the remaining runtime in one change:** higher
  quality long-term, but far riskier and impossible to validate behaviorally
  in one step; splitting after the migration is safer.
