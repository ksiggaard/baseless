# ADR-0160: Marketing site in `web/`, generated docs, GitHub Pages autopublish

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0009 (bundled guide), ADR-0015 (releases)

## Context

Prospective users need a public landing page that explains Baseless in plain
language, offers always-current downloads, and teaches them how to use the
app — including the advanced tools (Git sync, S3 storage, relations, rollups,
formulas, sharing, AI). The site must publish itself without manual steps.

## Decision

- **Location**: `web/` holds the sources (`index.html`, `styles.css`,
  `site.js`) and end-user guides in `web/guides/*.md` with a small front matter
  (`title`, `order`, `summary`). `web/` is not part of the packaged Electron
  app (`build.files` does not include it).
- **Build**: `scripts/build-site.mjs` (`npm run build:site`) renders the guides
  to HTML (embedded as tabs in the one-pager's `#docs` section and as
  standalone `docs/*.html` pages), generates the command reference table from
  `docs/guide/docs/07-commands.md` so it cannot drift, copies the app icon, and
  writes `downloads.json` (latest GitHub Release snapshot fetched at build
  time) plus `.nojekyll`/`404.html`. Output goes to `web/dist/` (gitignored).
- **Always-fresh downloads**: `web/site.js` paints from `downloads.json` and
  then re-fetches `https://api.github.com/repos/ksiggaard/baseless/releases/latest`
  in the browser on every visit; links fall back to `releases/latest`.
- **Autopublish**: `.github/workflows/pages.yml` builds and deploys with
  `actions/deploy-pages` on pushes to `main` touching the site/guide, after
  every successful Release workflow (`workflow_run`), on a daily schedule and
  by manual dispatch.
- **Audience**: marketing copy and guides are written for non-technical users
  (no implementation jargon); `test/site.test.ts` enforces this and the topic
  coverage.

## Consequences

- Adding a user-visible feature or protocol command: update
  `docs/guide/docs/*.md` (already mandatory) and, when it is user-facing, the
  matching `web/guides/*.md` guide; the command reference refreshes itself.
- Positive: no manual deploy; downloads track the latest release; docs never
  contradict the guide command list.
- Negative: the site depends on the GitHub Releases API at view time (graceful
  fallback when unavailable); custom domain needs `BASELESS_SITE_CNAME` repo
  variable.
- Invariants: `test/site.test.ts` pins the folder, guide set, build outputs,
  fresh-download logic and workflow triggers.
