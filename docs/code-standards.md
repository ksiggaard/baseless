# Code guidelines & module boundaries

See ADR-0129 for the background. These are **heuristics and review triggers**,
not enforceable quotas: clarity, cohesion, testability and safe data handling
matter more than exact line counts.

## 1. Size guidelines

Line counts are physical lines unless noted. Use them to start a review
conversation ("what are the separate reasons this changes?"), not to fail a
build or split a cohesive module artificially.

| Thing | Comfortable aim | Review prompt |
|---|---|---|
| New production module | ~200–300 lines | >500 lines unless it is one cohesive unit, data table, registry or generated/vendor file |
| Function | ~40–50 lines | >80 lines, deep nesting, many parameters, or multiple phases |
| Test file | focused around one feature/contract | split when navigation or shared fixtures become painful; large integration/property suites are fine when justified |

- **Cohesive long files are acceptable.** A pure parser/serializer, a data
  table or a registry of layouts/handlers can be long if it has one clear
  responsibility and is easy to test. A 250-line file mixing state, rendering,
  IPC and persistence is worse than a cohesive 450-line one.
- **Existing large files** (`electron/renderer/app.js`, `electron/main.js`,
  `core/src/create.rs`, `core/src/db.rs`, etc.) are legacy context, not a
  violation. When changing one:
  - extract the piece you are already touching if it makes the change safer,
    smaller to review or easier to test;
  - don't force unrelated boy-scout refactors or block a small fix because the
    surrounding file is huge;
  - avoid making a giant file meaningfully worse without a reason.
- **`electron/renderer/app.js`** should gradually shrink toward a
  bootstrap/state/event-wiring role. Prefer putting new feature logic,
  rendering and data rules in focused modules; small wiring/import changes in
  `app.js` are normal and fine. This is a direction of travel, not a ban.
- **Functions:** one job, early returns over deep nesting, options
  object/context over 4+ positional parameters, comments explaining *why* and
  invariants. Split by responsibility, not by line count.
- **Exempt from size discussion:** generated/bundled files (`*.bundle.js`,
  `dist/`, `core/target/`), vendored/font/icon/emoji data tables, snapshots,
  roadmap/guide/dev workspaces (`docs/guide/`, `dev-workspace/`), and intentional data
  files. CSS follows the same spirit: new feature styles belong near their
  feature or in a scoped file when practical; don't churn unrelated styles.

## 2. Single responsibility & SOLID as a lens

Use SOLID to ask better questions, not as a checklist that forces abstraction.

- **SRP — one reason to change per module/function.** Rendering, state
  transitions, persistence, validation and DOM/event wiring are different
  concerns. If explaining a module needs "and" repeatedly, consider splitting
  along those lines.
- **OCP — extend through data, registries and small hooks when natural.**
  Tables of layouts/languages/property types/handlers are usually better than
  growing a giant conditional; don't build a plugin framework for a one-off.
- **LSP — one contract for shared shapes.** Avoid silent semantic changes
  between callers (missing vs `null`, label vs key, row id vs `ID` column).
  Use shared helpers (`rowValue`) and typed protocol shapes rather than local
  reinterpretations.
- **ISP — pass narrow contexts.** A module receives the state, API and
  callbacks it actually uses, not the whole application object. Small explicit
  dependencies make code easier to test and reason about.
- **DIP — keep pure logic independent of the environment.** Models
  (filters, rows, calendars, charts, themes, etc.) take plain data and return
  plain data; DOM, `window`, Electron IPC, files and network live in adapters
  at the edges.
- **Avoid premature abstraction.** Two similar 15-line functions are often
  better than a generic abstraction with four flags and a callback. Extract
  when the shared concept is real, stable and independently testable.
- **No module-level mutable globals** unless it is an explicit cache with a
  clear reset path and test; prefer passing state explicitly.

## 3. Layer boundaries

```
core (Rust)  →  protocol / IPC  →  Electron main adapters  →  preload bridge  →  renderer models  →  app shell
```

- **Core (`core/src`)** owns workspace formats, op-log/DB semantics, locking,
  validation and mutations. Protocol dispatch is a thin table; command
  implementations live in focused feature modules. Keep UI/Electron concepts
  out of core.
- **Electron main (`electron/*.js`)** owns OS/process/Electron lifecycle and
  IPC handlers. Prefer thin handlers delegating to reusable, testable helper
  modules; don't grow feature logic in `main.js` when it has a clearer home.
- **Preload (`electron/preload.cjs`, `baseless-api.d.ts`)** is a narrow bridge.
  Any bridge change should update both and pass `test/baseless-api.test.ts`.
- **New renderer feature slices are written in TypeScript** under
  `electron/renderer/features/*.ts` with explicit context/state types and
  compiled to gitignored sibling `.js` by `npm run build:renderer` (ADR-0130).
  Do not commit generated feature `.js` or `.d.ts` twins for feature
  implementations. Existing plain JS model modules stay DOM-free/testable;
  add JSDoc + `tsconfig.jscheck.json` coverage as touched.
- **Renderer shell (`electron/renderer/app.js`)** bootstraps state, attaches
  events and delegates. Move feature slices out incrementally; keep wiring
  here and import feature `.js` outputs.
- **Dependency direction:** pure models shouldn't import the app shell or
  Electron/DOM APIs; avoid circular imports. A feature module imports shared
  helpers/types, not unrelated features.

## 4. File & naming conventions

- One module = one file; kebab-case names (`filter-model.js`,
  `git-workspace.js`); prefer domain/feature names over vague `utils.js` or
  `helpers.js`.
- Colocate a pure JS model with its `.d.ts` and `test/<feature>.test.ts` when
  it has testable logic. Prefer shared helpers over duplicated private copies
  (a static test guards the row-value contract).
- Keep public surfaces narrow and internal helpers private. Avoid barrel files
  that hide dependencies.
- Comments explain *why* and contracts (invariants, edge cases), not
  line-by-line mechanics. Non-obvious durable choices belong in an ADR or a
  short module header.

## 5. Tests, types and verification

- **TDD is mandatory** (`docs/how-we-work.md` §2): failing test first, watch it
  fail for the right reason, minimal implementation, full suite.
- Every bug fix gets a regression test; cross-cutting behaviour (row/column
  namespaces, view projections, protocol boundaries) gets contract/property
  tests rather than only examples.
- New/changed pure JS model modules should get JSDoc types and join
  `tsconfig.jscheck.json` when practical (ADR-0128). Prefer shared
  protocol/preload types over `any`.
- Before claiming done: `cargo test --manifest-path core/Cargo.toml`,
  `npm run test:ts`, `npm run typecheck`, and relevant `node --check` syntax
  checks. CI (`.github/workflows/test.yml`) enforces these on every PR;
  release builds are gated on the same tests.
- If a change touches protocol/UI, run the app on `dev-workspace` as described
  in `docs/how-we-work.md`.

## 6. Applying guidelines to legacy code

- **Extract when it helps the change at hand:** moving the touched
  responsibility out of a large file usually makes review and testing safer;
  avoid unrelated refactors in the same change.
- Keep pure refactors separate from behaviour changes when practical so
  regressions are easy to bisect.
- Don't reformat or reorder unrelated code while extracting; preserve
  behaviour first.
- **Line counts are not CI gates.** Use review judgment; if a file/function is
  unusually large or a convention needs an exception (generated file,
  protocol constraint, migration), say why in the PR/commit message. If a
  guideline is wrong, record an ADR rather than quietly fighting it.
