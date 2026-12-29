# ADR-0129: Code-size guidelines, SOLID lens and incremental legacy extraction

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner), implementation agent

## Context

Rapid feature history grew `electron/renderer/app.js` to ~40,000 lines and
~1,000 functions, with several other files over 1,000 lines. Pure models were
extracted and tested over time, but UI/state wiring and several core modules
remain monoliths. Review, merges, typing and bug isolation get harder as files
grow; recent row/projection bugs crossed module boundaries and were easier to
miss in one-file/one-function code.

At the same time, line counts are only a smell: a cohesive parser, registry or
data table can be long, while a short file mixing responsibilities is worse.
Hard numeric caps would encourage artificial splitting and block small fixes.
We want shared expectations for judgment, not mechanical quotas.

## Decision

- Record working **guidelines** in `docs/code-standards.md` and reference them
  from `AGENTS.md`, `docs/how-we-work.md` and `CONTRIBUTING.md`:
  - new production modules: comfortable around **200–300 lines**; beyond
    **~500** is a review prompt unless it is one cohesive unit/data
    table/registry/generated file;
  - functions: aim for **~40–50 lines**; beyond **~80**, deep nesting, many
    parameters or multiple phases is a prompt to consider splitting;
  - tests: keep focused; split when navigation/fixtures hurt, with no strict
    cap for integration/property suites;
  - generated/bundled/vendor/data/guide files are exempt.
- **Legacy large files** are context, not violations. When touching one,
  extract the changed responsibility if it makes the change safer/smaller/
  testable; don't require unrelated refactors or block small fixes because the
  file is big. Avoid materially worsening a giant file without a reason.
- **`electron/renderer/app.js` direction:** gradually shrink it toward
  bootstrap/state/event wiring; prefer new feature logic/rendering/data rules
  in focused modules. Small wiring/import changes in `app.js` are normal; this
  is not an absolute ban.
- Use SOLID as a lens, not a checklist: one reason to change per
  module/function (SRP), data/registries when extension is natural (OCP),
  shared contracts/helpers such as `rowValue` (LSP), narrow explicit contexts
  (ISP), plain-data pure models with side effects at the edges (DIP). Avoid
  premature abstraction and module-level mutable globals without a reset.
- Prefer layer direction: core owns workspace/mutation semantics; Electron
  main owns OS/IPC adapters; preload is a narrow typed bridge; renderer model
  modules stay DOM-free and node-testable; `app.js` delegates for wiring.
- Keep verification gates: TDD/adversarial tests, `npm run typecheck`
  including the `tsconfig.jscheck.json` allowlist (ADR-0128), and CI/release
  test jobs. **No hard line-count CI gate**: size stays a review heuristic;
  optional reports may surface outliers without failing builds.

## Consequences

- Positive: shared expectations without a quota culture; new code tends to
  have a clear home; legacy giants shrink when touched; reviewers know what to
  question; type checking/tests accrue module by module.
- Negative / costs: judgment is required and reviewers may disagree; there is
  no mechanical guarantee; extracting from legacy monoliths can touch
  source-grepping tests; app.js remains far over the comfortable size until
  incremental extraction happens.
- Invariants: line targets are review prompts, not build failures; generated/
  vendor/data files exempt; pure models keep side effects at the edges; new
  pure JS models get JSDoc/`tsconfig.jscheck.json` coverage when practical;
  CI remains green.
