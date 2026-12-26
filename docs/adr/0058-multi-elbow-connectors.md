# ADR-0058: Multi-elbow orthogonal connectors with draggable waypoints

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0037 (drawing block format and renderer)

## Context

Elbow connectors (`route: "orthogonal"`) previously always auto-routed with a
fixed two-bend midpoint path. Users could drag only the endpoints; there was no
way to move an elbow, route around obstacles, or add more than the automatic
elbows. The request is better arrow control, especially elbow arrows with as
many elbows as needed that can be dragged around.

## Decision

- **Persisted waypoints:** arrow/line elements gain an optional `waypoints:
  [[x,y], ...]` field (canonicalized and rounded, max 64 points) stored only
  for orthogonal routes in the compact drawing payload. `addArrow`/`addLine`
  accept initial waypoints; `connectorPoints` builds an orthogonal polyline
  through the resolved start anchor, each waypoint and the end anchor,
  inserting L-shaped elbows between any unaligned consecutive points while
  keeping every segment horizontal or vertical. Routes without waypoints keep
  the existing automatic two-bend geometry (and straight-line geometry for
  aligned endpoints). Straight/curved routes ignore waypoints.
- **Editable elbow model:** pure helpers in `drawing-model.js`:
  `ensureConnectorWaypoints` materializes the current rendered corners as
  editable waypoints for stable drag indices; `setConnectorWaypoint` moves one;
  `insertConnectorWaypoint` inserts a waypoint at a segment index (used by
  midpoint drag handles); `clearConnectorWaypoints` returns to automatic
  routing.
- **Canvas handles and dragging:** selected orthogonal arrows/lines render
  draggable `data-elbow` corner handles at every rendered elbow and smaller
  `data-add-elbow` midpoint handles on segments long enough to grab. Dragging an
  elbow moves its waypoint (the route re-orthogonalizes and adds elbows as
  needed); dragging a segment midpoint inserts a new waypoint there and moves
  it. Handles are editor-only and never included in SVG export. The properties
  panel adds an **Elbows** section with a hint and a **Reset elbows** button
  when custom waypoints exist; switching routing away from Elbow clears custom
  waypoints. Snapping applies to elbow drags like other drawing points.
- **Docs:** `docs/guide/docs/02-pages.md` documents elbow handles, midpoint
  add-elbow handles, unlimited elbows, and Reset elbows.

## Consequences

- Positive: elbow arrows can route around shapes with arbitrary numbers of
  bends; all geometry remains horizontal/vertical; waypoints persist in the
  drawing block and move with bound shapes (endpoints re-resolve while custom
  waypoints stay in place); no core format change beyond optional JSON field.
- Negative / costs: moving bound shapes may leave custom waypoints in old
  positions until adjusted; very tangled routes are still edited by dragging
  waypoints rather than an obstacle-avoiding autorouter; each drag
  materializes rendered corners as waypoints, which can add collinear points
  over many edits (cleared by Reset elbows).
- Invariants/tests: `test/drawing-elbows.test.ts` pins waypoint materialization,
  arbitrary waypoint routing/orthogonality, insertion, serialization
  round-trip, reset, selection/export handles, and UI/CSS/guide/ADR wiring.
  Existing drawing route tests remain green for automatic elbows.

## Alternatives considered

- **Fixed three-segment elbows only:** rejected; does not allow routing around
  multiple obstacles or the requested unlimited elbows.
- **Segment-offset constraints instead of waypoints:** rejected as harder to
  persist and reason about for arbitrary bends; explicit waypoints compose
  naturally with endpoint anchors and existing connector geometry.
- **Obstacle-aware autorouting:** rejected for now; a general router is a
  larger algorithm and unpredictable for hand-drawn diagrams. Manual waypoints
  give direct control with a small deterministic model.
