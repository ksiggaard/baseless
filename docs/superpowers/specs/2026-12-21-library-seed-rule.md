# Library "Unreferenced" seed rule — Design addendum

**Date:** 2026-12-21
**Addendum to:** `docs/superpowers/specs/2026-12-19-library-and-orphans-design.md`

## Why

The original fixpoint (`orphans = all candidates; remove x if an inbound edge
comes from a non-orphan`) has no seed: in a workspace with no external anchor
every element is unreferenced, including ordinary root sidebar pages.

## Decision (agreed in conversation)

- **The root sidebar is the seed.** A candidate is *anchored* when it is a root
  sidebar element: no parent (`parent` absent/empty, `parent_id` NULL/empty) or
  a non-empty `section`.
- `unreferenced`: start `orphans = candidates that are not anchored`; repeatedly
  remove any candidate with an inbound reference edge (parent, `[[id]]`,
  relation edge — row-sourced edges count from the owning database) whose source
  is not in `orphans`; stop when stable.
- **Parentless** stays: root elements with no parent (Source shows "—").
- An `orphan`-deleted descendant is parentless again → anchored → a normal root
  element; it is listed by **Parentless**, not by **Unreferenced**.

## Consequences

- Normal workspaces: root pages/databases and everything they reach are
  referenced; pages/databases reachable only from unanchored subtrees or pure
  cycles (e.g. parent cycles, link cycles with no root member) land in
  **Unreferenced**.
- No on-disk or protocol shape change; only the flag computation.
