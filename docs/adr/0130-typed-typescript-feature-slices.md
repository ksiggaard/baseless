# ADR-0130: Typed TypeScript feature slices compiled with esbuild

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner), implementation agent
- **Extends:** ADR-0128 (incremental JS type safety), ADR-0129 (module boundaries)

## Context

Feature slices extracted from `electron/renderer/app.js` were plain JS with
hand-written `.d.ts` declarations and an injected context. That worked for the
first slices but keeps implementation and declarations separate and allows
loose `any`/implicit contracts. The renderer has no build step for `app.js`
(`index.html` loads it directly), so typing only new slices needs a small
isolated build pipeline rather than a big-bang app.js conversion.

## Decision

- **New feature slices are written in TypeScript**:
  `electron/renderer/features/<name>.ts` with explicit context/state/item
  interfaces and shared DOM-builder types in `features/types.ts`. No `.d.ts`
  twins for feature implementations.
- **Build with esbuild:** `scripts/build-renderer-features.mjs` compiles all
  `features/*.ts` with `bundle: false` to sibling `features/*.js` (ESM, ES2022,
  browser platform). Generated `.js` files are gitignored build outputs, not
  committed sources.
- **Wiring:** `npm run build:renderer` builds once; `scripts/launch.mjs` builds
  once in prod and starts esbuild watch in dev (main's renderer watcher reloads
  the window when the output changes). `test`/`test:ts` prebuild, `dist` and
  `dist:linux` prebuild, and CI/release workflows run `npm run build:renderer`
  before tests/packaging so clean checkouts and packaged apps always contain
  the compiled JS.
- **Typechecking:** `tsconfig.json` includes
  `electron/renderer/features/**/*.ts`; `tsc --noEmit` is the strict type gate
  (`tsconfig.jscheck.json` remains for existing plain JS model helpers). Tests
  import the built `.js` at runtime, while TS resolves imports to `.ts` source.
- **Existing first slices** were migrated from JS+d.ts to typed TS and are
  checked by `tsc`; `app.js` remains plain JS (textual imports of feature
  `.js`) until it is progressively reduced/extracted.

## Consequences

- Positive: feature slices get real compile-time types, no declaration drift,
  keep small DOM/state/action modules testable with injected contexts; app
  packaging stays plain Electron without bundling `app.js`; build is fast and
  incremental in dev.
- Negative / costs: clean checkouts must run `npm run build:renderer` before
  launching/tests/packaging (wired into scripts/workflows); generated feature
  JS is not in Git; contributors need to edit `.ts`, not `.js`, and tests that
  inspect feature source read `.ts`.
- Invariants: feature `.ts` files pass strict `tsc`; `.js` outputs are ignored;
  CI/release build before packaging; test runtime imports resolved built JS;
  app.js only imports feature `.js` modules.
