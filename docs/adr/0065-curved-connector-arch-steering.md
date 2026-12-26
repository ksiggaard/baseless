# ADR-0065: Draggable arch steering for curved connectors

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0037 (drawing block format and renderer), ADR-0058 (connector drag handles)

## Context

Arched (`route: "curved"`) arrows and lines used a fixed quadratic arch: the
control point sat on the chord midpoint offset by a normal distance derived
only from the chord length. Users could choose Arched routing and drag the
endpoints, but could not make the arch taller, shallower, or flip it to the
other side of the chord. Elbow connectors already have draggable handles; the
curved route needed the equivalent steering control.

## Decision

- **Persisted signed arch offset:** arrow/line elements gain an optional numeric
  `arch` field, in world pixels, measured along the left-hand perpendicular of
  the resolved start-to-end chord. Positive values bow to one side, negative
  values to the other; `0` is an explicit flat curve. Omitted `arch` keeps the
  existing automatic default (`min(120, chordLength * 0.35)`). `addArrow` /
  `addLine` accept an initial `arch` for curved routes; canonical serialization
  stores it (rounded, clamped to ±2000) only when `route` is `"curved"`.
  Switching routing away from Arched clears `arch`, matching the way switching
  away from Elbow clears custom waypoints.
- **Pure helpers in `drawing-model.js`:** `connectorArchHandle(scene, el)`
  returns the rendered arch midpoint (quadratic Bezier at t=0.5) used by the
  drag handle; `setConnectorArchFromPoint(scene, id, point)` steers the curve so
  that midpoint passes through the given world point (solving
  `arch = 2 * dot(point - chordMidpoint, normal)`); `resetConnectorArch`
  removes the custom offset and restores the default arch. `connectorPoints`
  uses the stored offset when present, so geometry, bounds, hit testing, label
  midpoints and SVG export all follow the steered arch.
- **Canvas handle:** selected curved arrows/lines render an editor-only
  draggable `data-arch="1"` `.drawing-arch-handle` at the arch midpoint.
  Dragging it calls `setConnectorArchFromPoint` (with grid snap when enabled)
  and commits the drawing on release; it is excluded from SVG export like
  elbow/endpoint handles. The properties panel adds an **Arch** section with a
  hint and a **Reset arch** button when a custom arch is set.
- **Docs:** `docs/guide/docs/02-pages.md` documents the arch handle, flipping
  the arch to the other side, and Reset arch.

## Consequences

- Positive: curved arrows and lines can be shaped as needed; the arch follows
  bound endpoints because only the signed normal offset is stored, and the
  existing default geometry is unchanged when no custom arch is set.
- Negative / costs: the offset is absolute pixels rather than a ratio of chord
  length, so moving/resizing bound shapes preserves the offset while the chord
  changes; extreme offsets are clamped to ±2000 px. The stored field adds one
  optional JSON key for curved connectors only.
- Invariants/tests: `test/drawing-arch.test.ts` pins default/steered/flipped
  geometry, midpoint handle coordinates, reset, serialization round-trip,
  curved-only persistence, export exclusion, and UI/CSS/guide/ADR wiring.
  Existing drawing route and elbow tests remain green.

## Alternatives considered

- **Store the control point in world coordinates:** rejected; would detach
  from bound shapes and require rewriting coordinates whenever endpoints move.
- **Store an arch ratio of chord length:** rejected for direct manipulation;
  dragging the midpoint to a world point maps more naturally to an absolute
  perpendicular offset, and a ratio makes the height jump when endpoints move.
- **Slider-only control in the properties panel:** rejected as slower and less
  discoverable than dragging the curve's midpoint handle; the Reset arch button
  covers restoring the default without adding another numeric field.
