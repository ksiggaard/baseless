# ADR-0097: Apache-2.0 licence, attribution name policy and GitHub community health files

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper Siggaard (project owner)
- **Extends:** ADR-0014 (attribution and credits)

## Context

The repository is public on GitHub and distributes a desktop application and
core. GitHub's community standards profile highlighted missing community health
files: no LICENSE, code of conduct, contributing guide, security policy, issue
templates or pull request template. The project owner does not expect to earn
money from the project, wants to be credited along with the project when people
fork it, and does not want others to use the Baseless name/identity in a way
that confuses users about what is official.

[ADR-0014](0014-attribution-and-credits.md) already established `CREDITS.md`
and the in-app Credits view for third-party libraries and services, but the
project itself had no licence or redistribution/name policy.

## Decision

- **Project licence:** Apache License 2.0. The full canonical licence text is
  in `LICENSE`; `package.json` and the root entry of `package-lock.json` declare
  `"license": "Apache-2.0"`.
  - It is permissive: anyone may use, modify and redistribute the code
    (including commercially), matching the aim that the project is open and
    not monetised by the maintainer.
  - It requires attribution/credit: redistributed copies and derivative works
    must keep copyright/licence notices, mark modified files, include the
    `NOTICE` attribution and preserve attribution notices (Section 4).
  - It includes a patent grant and an explicit trademark limitation
    (Section 6: the licence does not grant permission to use project trade
    names/trademarks/product names beyond customary origin references and
    NOTICE reproduction).
- **Attribution and name policy:** `NOTICE` carries the project copyright
  (`Copyright 2026 Kasper Siggaard and the Baseless contributors`), Apache
  licence reference, original repository URL, attribution requirement and a
  pointer to `TRADEMARK.md`. `TRADEMARK.md` is a plain-language brand policy:
  forks may truthfully state they are based on/fork of Baseless, but must use
  distinct branding and must not use the Baseless name/logo/app identity in a
  way that suggests official status, endorsement or affiliation with Kasper
  Siggaard or the Baseless project.
- **Credits and docs:** `CREDITS.md` states that Baseless itself is Apache-2.0
  while third-party components remain under their own licences; `README.md`
  links the licence, NOTICE, name policy, credits and community documents;
  `DEVELOPMENT.md` points contributors to `CONTRIBUTING.md` and the licence.
- **Community health files:**
  - `CODE_OF_CONDUCT.md` — short, project-specific code of conduct: basic
    civil-behaviour expectations, maintainer discretion to moderate, and
    explicitly no formal enforcement process, community team or guaranteed
    response.
  - `CONTRIBUTING.md` — setup, TDD/ADR/guide-doc workflow, issue/PR process,
    security reporting pointer, AI-assisted contribution expectations,
    contribution licensing under Apache-2.0 and brand policy link; states
    plainly that this is a personal hobby project with no guarantee that
    issues, messages or PRs are answered, reviewed or acted on.
  - `SECURITY.md` — supported versions, private reporting via GitHub Security
    Advisories and fallback email, scope, safe-research expectations; no
    guaranteed acknowledgement, fix, credit or disclosure timeline.
  - `ACCESSIBILITY.md` — plain-language statement of supported accessibility
    features, known limitations, how to report barriers and how to contribute
    improvements; best-effort with no guaranteed response or fix.
  - `.github/ISSUE_TEMPLATE/config.yml` disables blank issues and links private
    vulnerability reporting; `bug_report.yml` and `feature_request.yml` are
    structured issue forms with environment/privacy reminders;
    `.github/pull_request_template.md` carries the testing, docs/guide, ADR,
    secrets and screenshot checklist.
- **Tests:** `test/community-files.test.ts` pins the licence files, NOTICE and
  name policy, package licence metadata, README links, community documents,
  issue/PR templates and this ADR.

## Consequences

- Positive: GitHub's community standards checklist is satisfied; contributors
  and users have clear licence, attribution, conduct, security and
  accessibility guidance; forks are welcome while redistribution keeps credit
  and modified versions cannot present themselves as official Baseless
  releases; the choice is aligned with the project's non-commercial intent
  without forbidding others from using it commercially.
- Negative / costs: Apache-2.0 has more obligations than MIT (NOTICE, modified
  file notices, patent terms); the maintainer must keep `NOTICE`,
  `TRADEMARK.md` and community docs current; enforcement of the name policy
  and code of conduct is a human/best-effort process; the project is a
  personal hobby project and makes no promise of support, maintenance or
  response; this is project policy documentation, not legal advice, and formal
  trademark registration (if ever desired) is a separate decision.
- Invariants: `LICENSE` remains the full unmodified Apache-2.0 text;
  redistributed derivatives must keep copyright/licence/NOTICE attribution;
  the name policy must allow truthful "based on Baseless"/fork references and
  must not contradict the Apache-2.0 rights to use, modify and share the code;
  third-party attribution remains in `CREDITS.md` and the in-app Credits view.

## Alternatives considered

- **MIT licence:** simpler and very permissive, and requires preserving the
  copyright/licence notice, but has no explicit patent grant, NOTICE mechanism
  or trademark clause. Rejected because Apache-2.0 better expresses attribution
  expectations plus explicit name/trademark protection for the project.
- **MPL-2.0:** file-level copyleft with patent terms and source-sharing for
  modified files; a reasonable choice for keeping improvements open, but more
  restrictive for people embedding Baseless code and more complex for a small
  desktop app. Rejected in favour of a permissive licence.
- **GPL/AGPL:** strong copyleft would discourage some reuse and does not match
  the goal of open adoption without monetisation; AGPL is aimed at network
  services and is unnecessary for a local-first app. Rejected.
- **No licence / "all rights reserved":** not open source and prevents people
  from legally using or contributing to the project; rejected.
- **Custom licence:** harder for GitHub/tooling to recognise and riskier for
  contributors; the standard Apache-2.0 plus a separate brand policy covers the
  goals with well-understood terms.
- **Adding a separate name-policy section only to the README:** rejected as the
  sole location — `NOTICE` travels with redistributions and `TRADEMARK.md` gives
  forks a clear, linkable policy.
