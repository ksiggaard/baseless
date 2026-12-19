# ADR-0003: Frontmatter parsed by yaml-rust2; deterministic hand-written emitter

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** Kasper, implementation agent

## Context

`docs/*.md` frontmatter was parsed by a deliberately tiny hand-rolled parser
(`key: value` lines, inline `[a, b]` arrays only) and emitted by ad-hoc string
quoting. Arbitrary page properties, nested maps, block lists, and escapes
broke or corrupted round-trips.

## Decision

- Use **`yaml-rust2`** (not `serde_yml`, which is deprecated/unmaintained) to
  parse the leading `---` YAML block into a JSON-typed map
  (`core/src/frontmatter.rs::parse`).
- Keep a **hand-written deterministic emitter** (`frontmatter::emit`) with a
  fixed key order (`id`, then `title`, `created_at`, `updated_at`,
  `created_by`, `last_edited_by`, then remaining keys in map order), minimal
  quoting, and support for nested maps and block lists.
- `parse` returns `(valid, map, body)`; a file without a closed `---` block is
  not valid frontmatter and its content is treated as body. Empty frontmatter
  (`---\n---`) is a valid empty map.
- `scan_docs` / `find_page_file` keep their existing signatures via
  `db::parse_frontmatter_pub`.

## Consequences

- Nested objects, block lists, quoted colons/quotes/escapes, and
  numeric-looking strings round-trip (string `"42"` stays a string).
- Emitted formatting is stable across read→save round-trips.
- Adds one dependency (`yaml-rust2`).
- Tests: unit tests in `core/src/frontmatter.rs`
  (`parses_nested_maps_block_lists_and_escapes`,
  `emit_roundtrips_nested_and_block_list_values`,
  `blocks_without_frontmatter_or_unclosed_are_invalid`) plus existing
  `save_page`/`create` integration tests.

## Alternatives considered

- **Extend the hand-rolled parser**: rejected — too many edge cases to own.
- **serde_yml**: rejected — deprecated shim.
