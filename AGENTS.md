# Baseless — agent instructions

Read `docs/how-we-work.md` first. It is the working agreement for this repo.

Non-negotiables:

- **TDD**: write a failing test first, watch it fail for the right reason,
  make minimal code pass, run the full suite. No production code without a
  failing test. See `docs/how-we-work.md` §2.
- **ADRs**: record decisions (libraries, on-disk format, protocol semantics,
  non-obvious rulings, rejected options) in `docs/adr/NNNN-*.md` using
  `docs/adr/TEMPLATE.md`, and add them to `docs/adr/README.md`. Never delete
  an ADR; supersede it. See `docs/how-we-work.md` §3.
- **No silent deviations**: if an ADR or spec is wrong, supersede it / record
  a ruling instead of quietly coding around it.
- **Verify before claiming done**: `cargo test --manifest-path core/Cargo.toml`,
  `npm run test:ts`, `npm run typecheck`, and run the app when touching
  protocol/UI (`BASELESS_ROOT=$(pwd)/dev-workspace npm start -- --prod`).
- **Bundled guide**: `docs/guide/` is the in-app read-only documentation
  workspace. Any change to protocol commands, file formats, locking/read-only
  rules or user-facing features must update it in the same change
  (`core/tests/guide_docs.rs` checks the command reference covers every
  protocol command). See `docs/how-we-work.md` §6 and ADR-0009.
- **Code guidelines (ADR-0129)**: follow `docs/code-standards.md`. These are
  heuristics, not hard quotas: new production modules are comfortable around
  200–300 lines (>500 is a review prompt for cohesive/data/registry files
  excepted); functions ~40–50 (>80 prompts a look). When touching a large
  legacy file, extract the piece you're changing if it makes the change safer
  or more testable; don't force unrelated refactors. Prefer new feature logic
  in focused modules rather than growing `electron/renderer/app.js`, which is
  gradually moving toward wiring/bootstrap only. Keep pure models DOM/IPC-free
  and use shared contracts/helpers (e.g. `rowValue`).
- **Do not commit**: `core/target/`, `node_modules/`, `*.sqlite*`,
  `.baseless/`, `dist/`.

Existing ADRs (see `docs/adr/README.md` for the index):
0001 op-log source of truth · 0002 overlay gate · 0003 yaml-rust2 frontmatter ·
0004 refs & edges · 0005 mutations & rollups · 0006 node identity & chaining ·
0007 compaction · 0008 mobile snapshot.
