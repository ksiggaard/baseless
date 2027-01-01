# How we work on Baseless

This is the working agreement for contributors (human and AI). It records the
process we actually follow — TDD, ADRs, small commits — and what to do when a
decision is not already covered.

## 1. Read before writing

- Read `docs/adr/README.md` and the relevant ADRs before changing on-disk
  formats, the core protocol, or reducer semantics.
- The code is the behaviour; ADRs are the *why*. If they disagree, treat it
  as a bug to report/fix, not something to paper over.
- Check `docs/superpowers/specs/` and `docs/superpowers/plans/` for feature
  designs before inventing a new shape.

## 2. Test-driven development (mandatory)

For **every** behaviour change and bug fix:

1. Write a failing test that names the production change it pins.
2. Run it and **watch it fail for the right reason** (not a typo/import error).
3. Write the minimal code to pass.
4. Run the whole suite (`cargo test --manifest-path core/Cargo.toml` plus
   `npm run test:ts`) and confirm green with no new warnings.
5. Commit — one logical change per commit, message says what and why.

Never write production code before a failing test exists. If you already
wrote code without one, delete it and start from the test. Tests live in
`core/tests/*.rs` (Rust integration) or colocated `#[cfg(test)]` in
`core/src/*.rs` for private helpers, and `test/**/*.test.ts` for renderer
modules / the TS reducer oracle.

## 3. Decisions go in ADRs (not in your head, not in commit messages)

When you choose a library, change a data/on-disk/protocol shape, pick a
non-obvious semantic, or deliberately defer/reject an option:

1. Copy `docs/adr/TEMPLATE.md` to `docs/adr/NNNN-kebab-title.md`.
2. Fill Context / Decision / Consequences / Alternatives considered.
3. Add the row to the index in `docs/adr/README.md`.
4. If it supersedes a prior ADR, update that ADR's Status line; never delete.

Routine bug fixes and UI tweaks do not need an ADR. When in doubt: if a
future contributor could ask "why is it like this?", write it down.

The ADR list is how we remember earlier choices: `0001` source of truth,
`0002` overlay gate, `0003` frontmatter/yaml-rust2, `0004` refs/edges,
`0005` mutations & rollups, `0006` node identity & chaining, `0007` compaction,
`0008` mobile snapshot.

## 4. Rulings during execution

When a plan/spec is silent or conflicts with reality mid-task, decide the
smallest change that satisfies the spec and record it:
- briefly in the commit message if local, and
- as an ADR if it changes a durable convention or semantic.

Do not silently deviate from an ADR. If the ADR turns out wrong, supersede it
with a new one.

## 5. Verification before claiming done

- `cargo test --manifest-path core/Cargo.toml` — all green.
- `npm run test:ts` — all green.
- `npm run typecheck` — clean.
- `node --check electron/renderer/app.js` if the renderer changed.
- Run the app when touching protocol/UI integration:
  `BASELESS_ROOT=$(pwd)/dev-workspace npm start -- --prod`.
  Build the release core first: `cargo build --release --manifest-path core/Cargo.toml`.

Report the commands and their results; "should pass" is not evidence.

## 6. Keep the bundled guide current (mandatory)

`docs/guide/` is a real read-only workspace bundled with the app and copied to
`<userData>/guide` on version change (`workspace.json.version` mirrors
`package.json`). It is the in-app documentation ("Documentation" in the
workspace menu).

- Any change to protocol commands, file formats (`log/`, `docs/*.md`,
  `workspace.json`, `.baseless/`), locking/read-only rules, or user-visible
  features must update the matching page(s) in `docs/guide/docs/` in the same
  change. New protocol commands must be added to `07-commands.md`.
- `core/tests/guide_docs.rs` guards drift: it loads the guide through the core
  (must ingest with zero quarantine/conflicts, read-only) and asserts the guide
  text mentions every command the protocol dispatcher accepts.
- Bump `docs/guide/workspace.json` `version` (and `package.json` `version`)
  when shipping a changed guide so installed copies refresh.
- See ADR-0009.

## 6b. Keep the marketing site current (mandatory)

`web/` is the public one-pager and end-user guide set published to GitHub
Pages by `.github/workflows/pages.yml` (ADR-0160). Whenever a user-visible
feature, setting, shortcut, storage/sync option or protocol command changes,
update the matching `web/guides/*.md` guide in the same change as the bundled
guide. Write for non-technical users: showcase what it does before how, keep
implementation jargon out, and keep advanced tools (Git, S3, relations,
rollups, formulas, sharing, AI) explained step by step. The protocol command
table is generated from `docs/guide/docs/07-commands.md`; `test/site.test.ts`
guards the folder, guide coverage and workflow. Build locally with
`npm run build:site` (output in `web/dist/`, never commit it). Regenerate the
screenshots in `web/img/` from the real app with `npm run screenshots`
(launches a throwaway copy of `dev-workspace/` on the default theme, captures
1280×800 WebP via CDP); needs a built `baseless-core` and ImageMagick.

## 7. Database migrations (workspace format changes)

Any release that modifies the on-disk **workspace** structure or semantics
(`workspace.json` fields needing a rewrite, `log/` ops, `docs/*.md`
frontmatter/body shapes, asset paths) must add a `Migration` to
`core/src/migrations.rs` in the same release:

- append a new strictly increasing `version` (never edit/remove an old one),
  set `app_version` to the release, write a user-facing `title`/`description`,
  set `data_loss_risk`, and implement a retry-safe `run(&Path)`.
- every build bundles all migrations, so skipped upgrades apply every newer
  migration in order; `workspace.json` `schema_version` is stamped after each
  successful migration.
- add tests in `core/tests/migrations.rs` (including that `dry_run` leaves the
  original workspace untouched); update the bundled guide and
  `docs/guide/workspace.json` `schema_version` (guarded by a test). The warning
  dialog offers a sibling backup and a sandboxed dry run; the CLI
  `scripts/migrate-workspace.mjs` offers the same dry-run/apply flow.
- releases with no workspace format change add no migration and show no
  migration warning (the UI only warns when pending migrations exist).
- the disposable `local/index.sqlite` index and its automatic schema updates
  in `db::open` are not workspace migrations.
- see ADR-0025 for the warning/confirmation flow and protocol commands
  (`workspace_migrations`, `workspace_migrate`).

## 8. Repo conventions

- **Core** (`core/`): Rust, `rusqlite` (bundled), `yaml-rust2`. Modules:
  `reducer` (in-memory reference), `db` (SQLite materializer + schema),
  `create` (page/DB write paths + mutation commands), `frontmatter`, `node`
  (identity/heads), `compact`, `snapshot`, `protocol` (NDJSON dispatch).
- **Shell** (`electron/`): vanilla JS Electron; `main.js` spawns the core and
  proxies `api.request(cmd, args)`; renderer is `electron/renderer/app.js`.
- **Dev workspace**: `dev-workspace/` ("Baseless Dev") is the committed
  showcase workspace covering the whole feature set. It is generated by
  `scripts/build-dev-workspace.mjs` (`npm run build:dev-workspace`) and
  `test/dev-workspace.test.ts` fails if it drifts or loses a feature; see
  ADR-0152. Do not hand-edit it.
- **Generated/ignored**: `node_modules/`, `*.sqlite*`, `dist/`,
  `core/target/`, `.baseless/`. Do not commit build artifacts.
- **Protocol**: one JSON request per line on core stdin, one response per
  line on stdout. New commands are added in `protocol.rs::dispatch`; mutating
  commands must go through the overlay gate (`is_read_only`).
- **Op-log writes**: always via `create::write_and_ingest` or
  `create::write_segment_ops` (which chains `prev_segment_ids` and updates
  `heads.json`). Never stamp `"local"` or an empty `prev_segment_ids` manually.
- **Derived data**: rollups/refs live only in SQLite; never write computed
  values into segments.
- **Frontmatter**: parse with `frontmatter::parse`, emit with
  `frontmatter::emit` (deterministic key order). Don't hand-quote YAML.
- **Workspace meta**: `workspace.json` (`name`, `readonly`, `version`,
  `last_client`) is read by `core/src/workspace.rs`; `readonly: true` blocks every mutating command
  in `protocol.rs::dispatch`. Locks: page frontmatter `locked: true`,
  database `tables.locked`; `set_locked` toggles them; checks live in
  `create.rs`. See ADR-0009.
- **Bundled guide**: `docs/guide/` (read-only workspace) is copied to
  `<userData>/guide` by `electron/guide-sync.js`; update it with code changes.

## 9. Code guidelines & module boundaries

Follow `docs/code-standards.md` (ADR-0129). These are judgment heuristics, not
hard line quotas:

- **Size prompts, not caps:** new production modules are comfortable around
  200–300 lines (beyond ~500 is a review prompt unless cohesive/generated/
  data/registry); functions ~40–50 (beyond ~80 invites a look at
  responsibility/nesting/parameters). Split by responsibility, not line count.
- **Legacy large files:** when touching one, extract the piece you're changing
  if it makes the change safer, smaller to review or easier to test. Don't
  require unrelated refactors or block small fixes because a file is big.
  Prefer new feature logic in focused modules rather than growing
  `electron/renderer/app.js`, which should gradually move toward wiring only.
- **SOLID as a lens:** one reason to change per module/function (SRP),
  data/registries when natural (OCP), shared contracts/helpers like `rowValue`
  (LSP), narrow explicit contexts (ISP), pure plain-data models with side
  effects at the edges (DIP). Avoid premature abstraction and module-level
  mutable globals without a reset.
- **Layer direction:** core owns workspace/mutation semantics; Electron main
  owns OS/IPC adapters; preload is a narrow typed bridge; renderer models are
  DOM-free/node-testable where practical and don't import the app shell or
  Electron/DOM APIs.
- New/changed pure JS model modules get JSDoc types and join
  `tsconfig.jscheck.json` when practical. No hard line-count CI gate.

## 10. Commit checklist

- [ ] Failing test existed and was seen failing before the fix/feature.
- [ ] Full Rust + TS suites green; typecheck clean.
- [ ] ADR added/updated if a decision was made.
- [ ] Workspace format change has a bundled migration + guide `schema_version` (ADR-0025).
- [ ] No build artifacts or local-only files staged (`git status`).
- [ ] Code guidelines considered (`docs/code-standards.md`): changes are
      reasonably scoped, new logic has a sensible home (not needlessly grown
      into `app.js` or another giant file), and any unusual exception has a
      reason in the PR/commit message.
- [ ] Commit message: `type(scope): what` and, in the body, why + any ruling.
