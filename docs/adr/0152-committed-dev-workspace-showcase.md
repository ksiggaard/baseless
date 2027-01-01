# ADR-0152: Committed `dev-workspace/` showcase as the development workspace

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent

## Context

Development and the Electron E2E suite have relied on `samples/acme`, a local,
git-ignored workspace that exists only on one machine. Consequences:

- CI's `e2e` job fails on every PR (`ENOENT: samples/acme`), so the E2E check
  has been red and ignored.
- Manual smoke runs (`BASELESS_ROOT=samples/acme npm start -- --prod`) need
  hand-maintained local content that drifts from the feature set; nothing
  guarantees a new feature is represented anywhere.
- `samples/acme` mixes personal content with feature demos and is not
  reproducible.

We need one committed, always-current workspace that exercises the whole
feature set, is safe to verify against, and stays in sync by construction.

## Decision

- Add a committed workspace at `dev-workspace/` named **Baseless Dev**. It is
  generated, not hand-edited: `scripts/build-dev-workspace.mjs` rewrites the
  folder deterministically (fixed IDs, fixed timestamps, content-addressed
  assets, one seed segment with a computed sha256), following the same
  on-disk shapes as `docs/guide/` (frontmatter pages in `docs/`, seed
  `log/0001-dev.ndjson`, `assets/`).
- The workspace covers the entire feature set: every block type (headings,
  lists, todo, quote, spoiler, code with linenos/preview, divider, step,
  image/audio/video, link styles, page link, table, inline database, drawing,
  chart, math, graph, mermaid, columns), all page types (page, database, quiz,
  slides, drawing), every quiz question type (single, multiple, number,
  ordering, date) with rounds, every slide layout, all database property
  types including relation/rollup/formula/button/place/id/long_text, all
  view layouts (table, list, board, calendar, dashboard, timeline) and rich
  formulas, plus charts, drawings and media.
- A drift test (`test/dev-workspace.test.ts`, part of `npm run test:ts`)
  regenerates into a temp dir and compares byte-for-byte against
  `dev-workspace/`, and asserts the feature inventory above is present. Adding
  a feature family (a block type, property type, quiz type, slide layout,
  view layout) without adding it to the showcase fails the test.
- Delete the `samples/acme` convention. `test/e2e/harness.ts` `sampleWorkspace()`
  copies `dev-workspace/` instead; `test/e2e/sample-flows.e2e.ts` asserts the
  showcase's titles/content; the smoke-run instruction in
  `docs/how-we-work.md` and `docs/e2e-testing.md` points at `dev-workspace/`.
  The release script `scripts/quiz-walkthrough.mjs` defaults to
  `dev-workspace/` too.
- The bundled read-only guide (`docs/guide/`) remains separate and unchanged
  in purpose (it is the user-facing documentation workspace).

## Consequences

- Positive: E2E runs in CI against committed content (no more `samples/acme`
  ENOENT); every feature is demonstrated in one place; a regression in block
  parsing, page rendering or features is visible in a real workspace; a single
  command rebuilds the showcase.
- Negative / costs: `dev-workspace/` is a large tracked diff whenever features
  or the generator change; generated media assets add repo weight (kept small
  and synthetic). Content is synthetic, so it does not reflect real usage.
- Invariants: `build-dev-workspace.mjs` output is deterministic (byte-stable);
  `test/dev-workspace.test.ts` guards drift and the feature inventory;
  `dev-workspace/` must load through the core with zero quarantine/conflicts
  and its seed segment must be checksum-valid.

## Alternatives considered

- **Keep `samples/acme` uncommitted + add a separate showcase:** does not fix
  the CI E2E failure and keeps two sample workspaces.
- **Hand-maintained committed workspace:** drifts silently; no enforcement.
- **Copy `samples/acme` into the repo:** contains personal media and random
  IDs/timestamps; not reproducible and not comprehensive.
