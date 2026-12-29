# ADR-0128: Incremental JS type safety via protocol/preload types and a checkJs allowlist

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner), implementation agent
- **Related:** ADR-0127 (row-model contract)

## Context

The Electron renderer and main process are plain JavaScript (no renderer build
step; `index.html` loads `app.js` directly). `npm run typecheck` only covered
`src/` and `test/`; the hand-written `.d.ts` files were never checked against
the JS implementations, and `window.baseless` had no ambient type. A strict
`checkJs` run over `app.js` alone produces thousands of errors, mostly implicit
`any`/DOM/state typing, so a wholesale TS conversion would be a large risky
change without a build pipeline. The high-value risk is the data boundary
(protocol responses, preload bridge, row/value helpers), not DOM event wiring.

## Decision

- Add shared protocol/data-shape declarations in `electron/protocol-types.d.ts`
  (`CoreResponse`, `ColumnDef`, `RowMeta`, `TableRow`, `TableResponse`,
  `PageResponse`, `WorkspaceInfo`, `RowValueDef`).
- Add `electron/baseless-api.d.ts` declaring `Window.baseless` from the preload
  bridge (`electron/preload.cjs`), included by the main tsconfig. A test
  (`test/baseless-api.test.ts`) parses both files and fails on key drift.
- Add `tsconfig.jscheck.json` (`allowJs`, `checkJs`, strict) with a small,
  passing allowlist of pure data-model modules (`row-value.js`, `table-sort.js`,
  `database-search.js`, `relation-model.js`) and run it from
  `npm run typecheck` (so CI/release run it too). New/edited pure modules should
  be annotated with JSDoc and added to the allowlist; `app.js` is not checked
  yet and should be reduced by extracting/typing modules incrementally.
- Keep runtime contract/property tests and Rust core validation as the primary
  safety net; TS is erased at runtime and `checkJs` only guards the allowlisted
  modules.

## Consequences

- Positive: preload API drift and missing bridge methods are caught at
  typecheck; row/protocol shapes are documented once; pure lookup/sort/search/
  relation helpers are checked under strict `checkJs`; no renderer build step
  or big-bang rewrite.
- Negative / costs: most JS remains unchecked; `.d.ts` files for other modules
  are still hand-written; `any` remains in generic preload signatures until
  individual payloads are modeled; adding a pure module to the allowlist may
  require JSDoc cleanup.
- Invariants: `npm run typecheck` runs both configs; `BaselessApi` covers every
  preload key; allowlisted JS modules compile under strict `checkJs`; app.js
  remains plain JS until extracted in slices.

## Alternatives considered

- **Convert all renderer JS/app.js to TS now:** rejected — ~7,000 strict
  errors in `app.js` alone, requires a renderer build step, and DOM wiring is
  low-risk per effort.
- **Just rename JS to TS with `any`/`ts-ignore`:** rejected — silences the
  compiler and gives false confidence.
- **Keep only `.d.ts` hand-written declarations:** rejected — drift is
  invisible; the preload and allowlist typecheck now bind them to real code.
