# Contributing to Baseless

Thanks for considering a contribution! Baseless is a local-first notes and
databases desktop app, built with a Rust core and a vanilla JavaScript
Electron shell under the Apache License 2.0. It is a personal hobby project,
not a staffed or maintained product: bug reports, feature requests,
documentation fixes, accessibility improvements and pull requests may be
submitted, but there is **no guarantee** that any issue, message or pull
request will be read, answered, reviewed, accepted or acted on. The maintainer
may ignore, close or lock issues/PRs at any time, with or without explanation.

## Before you start

- Read [README.md](README.md), [DEVELOPMENT.md](DEVELOPMENT.md),
  [docs/how-we-work.md](docs/how-we-work.md) and
  [docs/code-standards.md](docs/code-standards.md). The working agreement is
  mandatory for code changes: **TDD**, ADRs for durable decisions, and keeping
  the bundled guide current. The code guidelines are judgment heuristics (not
  hard line quotas): prefer focused modules and put new feature logic in its
  own module rather than growing the `app.js` monolith; when touching large
  legacy files, extract the piece you're changing if it makes the change
  safer or easier to test.
- For a large feature, protocol/on-disk format change or UI redesign, please
  open an issue first so the design can be discussed before you spend time on
  a large implementation. Small fixes and docs changes can go straight to a
  pull request.
- Follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security
  vulnerabilities privately as described in [SECURITY.md](SECURITY.md), not in
  a public issue.
- Please do not include API keys, secrets or private workspace content in
  issues, commits or pull requests.
- The Baseless name and app identity identify this project; forks are welcome
  under their own distinct branding. See [TRADEMARK.md](TRADEMARK.md).

By submitting a pull request or other contribution, you agree that your
contribution is licensed under the [Apache License 2.0](LICENSE), the same
licence as the project, and that you have the right to submit it.

## Development setup

Requirements: Node.js 22+ (CI uses Node 22), npm, and a stable Rust toolchain
with Cargo. If you use `mise`, prefix Cargo commands with
`mise x rust@stable --` or set a default Rust version once.

```bash
npm install
cargo build --release --manifest-path core/Cargo.toml
BASELESS_ROOT=$(pwd)/dev-workspace npm start -- --prod
```

Useful checks:

```bash
npm run test:ts
cargo test --manifest-path core/Cargo.toml
npm run typecheck
node --check electron/renderer/app.js   # when the renderer changed
```

`npm test` runs both the TypeScript and Rust suites. See
[DEVELOPMENT.md](DEVELOPMENT.md) for the project layout, release process and
packaging details.

## How to contribute a change

1. Fork the repository and create a focused branch from `main`.
2. **Write a failing test first** for every behaviour change or bug fix, watch
   it fail for the right reason, then make the minimal implementation and run
   the full test suites. See [docs/how-we-work.md](docs/how-we-work.md) §2.
3. Record durable decisions (libraries, on-disk/protocol shapes, non-obvious
   semantics) in a new ADR in `docs/adr/` and add it to `docs/adr/README.md`.
   Never delete an ADR; supersede it instead.
4. Update the bundled guide in `docs/guide/docs/` when you change protocol
   commands, file formats, locking/read-only rules or user-facing features.
   Bump the guide version when shipping changed documentation (ADR-0009).
5. If the workspace format changes, add a migration and tests as described in
   [docs/how-we-work.md](docs/how-we-work.md) §7.
6. Keep changes focused and match the surrounding style. Avoid reformatting
   unrelated files or committing generated/build artifacts (`node_modules/`,
   `core/target/`, `dist/`, `*.sqlite*`, `.baseless/`).
7. Use clear commit messages such as `fix(pages): handle empty table rows` with
   the reason in the body. Do not commit secrets, API keys or real private
   workspaces.
8. Open a pull request using the pull request template. Fill in the summary,
   related issue, testing commands you ran and any screenshots/recordings for
   UI changes. Keep the PR description honest about limitations and breaking
   changes.

For UI or protocol changes, run the app against `dev-workspace` and manually
check the affected flow in addition to the automated tests. Report the
commands and results you ran in the PR.

## Reporting bugs and requesting features

Use the issue templates on GitHub for [bug reports](.github/ISSUE_TEMPLATE/bug_report.yml)
and [feature requests](.github/ISSUE_TEMPLATE/feature_request.yml). Include the
Baseless version, operating system and clear reproduction steps, and redact
any private workspace data or secrets. Security issues should follow
[SECURITY.md](SECURITY.md) instead of being posted publicly.

Baseless is maintained on a **best-effort** basis when the maintainer has time
and interest. There is no support contract, SLA, guaranteed response time,
roadmap or obligation to fix, review, merge or even reply to anything. Issues
and pull requests may be closed, left unanswered or ignored. You are welcome to
fork and change the project under its licence if you need something changed.

## AI-assisted contributions

AI-assisted contributions are allowed, but the human contributor remains
responsible for the change: review the code, tests and documentation, check
for secrets or private data, and make sure the result follows the same rules
as any other contribution. Do not paste private workspace content or API keys
into an AI tool when preparing a contribution.

## Licence

The project is licensed under the [Apache License 2.0](LICENSE). Keep the
copyright, licence and [NOTICE](NOTICE) notices with redistributed copies and
modified files as required by the licence. Third-party components and services
remain under their own licences; see [CREDITS.md](CREDITS.md).
