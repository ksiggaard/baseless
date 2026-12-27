# ADR-0072: Spoiler creation, selection and show/hide

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

ADR-0042/ADR-0049 made spoilers hidden by default with redaction bars and an
eye button. Creating a spoiler from the slash menu or **Turn into** left it
hidden, so the focus request had no editable element to land in and the user
could not type immediately. A hidden spoiler also had `pointer-events: none` on
its content and no row click/arrow selection path, so it could not be selected
as a block for moving/deleting or toggling without first finding the eye button.

## Decision

- **Creation starts revealed and focused:** newly created spoilers — from a
  slash command or **Turn into → Spoiler** — get their block uid added to the
  session-only `state.revealedSpoilers` set before render,
  and focus moves into its editable at the end of the text. Existing spoilers
  loaded from disk remain hidden by default (redaction bars), preserving
  ADR-0049's hidden visual.
- **Hidden spoilers are selectable blocks:** a hidden spoiler row uses
  `selectableAttrs` and clicking its redaction area selects the block
  (`selectBlockForKeyboard`) instead of doing nothing. Arrow-key navigation
  (`applyBlockNav`) treats a hidden spoiler as a selectable block rather than
  trying to focus a non-editable text area.
- **Keyboard show/hide:** with a hidden spoiler selected, **Enter** or
  **Space** reveals it and places focus in its editable. The eye button and a
  **Hide spoiler / Show spoiler** block-menu item toggle visibility through
  `setSpoilerRevealed`, which updates `state.revealedSpoilers`, replaces only
  the affected row in place (falling back to `rerenderMain` if needed), and
  focuses the text when shown or selects the block when hidden.
- **Revealed spoilers remain editable/selectable text:** while shown they use
  the normal contenteditable, text selection, inline formatting, copy button
  and editing keyboard behaviour. Empty focused blocks show their placeholder
  (including `Spoiler text`).

## Consequences

- Positive: creating a spoiler is immediately typeable; hidden spoilers are
  reachable by mouse and keyboard navigation; hiding/unhiding no longer
  rebuilds the page DOM or blinks; existing hidden-by-default pages behave as
  before.
- Negative / costs: reveal state is still session-only and not persisted;
  hidden spoilers show a selected outline rather than text until revealed.
- Invariants/tests: `test/spoiler-block.test.ts` pins creation reveal/focus,
  hidden-row click/arrow selection, Enter/Space reveal, in-place eye/menu
  toggle, focused placeholder CSS, guide text and this ADR.

## Alternatives considered

- **Make every spoiler revealed on page load.** Rejected: existing hidden
  content should stay redacted by default; only deliberate creation starts
  revealed for editing.
- **Focus the hidden redaction area directly.** Rejected: a hidden spoiler is
  not editable; selecting the block gives clear affordance and lets Enter/Space
  reveal it.
- **Keep full `rerenderMain` for eye toggles.** Rejected: in-place row
  replacement avoids scroll/layout stutter and keeps async blocks stable.
