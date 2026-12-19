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
  protocol/UI (`BASELESS_ROOT=$(pwd)/samples/acme npm start -- --prod`).
- **Bundled guide**: `docs/guide/` is the in-app read-only documentation
  workspace. Any change to protocol commands, file formats, locking/read-only
  rules or user-facing features must update it in the same change
  (`core/tests/guide_docs.rs` checks the command reference covers every
  protocol command). See `docs/how-we-work.md` §6 and ADR-0009.
- **Do not commit**: `core/target/`, `node_modules/`, `*.sqlite*`,
  `.baseless/`, `dist/`.

Existing ADRs (see `docs/adr/README.md` for the index):
0001 op-log source of truth · 0002 overlay gate · 0003 yaml-rust2 frontmatter ·
0004 refs & edges · 0005 mutations & rollups · 0006 node identity & chaining ·
0007 compaction · 0008 mobile snapshot.
