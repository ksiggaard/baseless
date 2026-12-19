// Undo/redo history for a page's edits. Snapshots are plain objects
// ({title, blocks, properties}); the helper is pure and unit-tested.
//
// Model: `current` is the last recorded state. `record(next, {coalesce, now})`
// records a NEW state: if it differs from `current`, the previous `current`
// goes on the undo stack (unless coalescing merges it into the same step).
// `undo()`/`redo()` move `current` and return the state to restore.

/**
 * @param {number} limit max undo snapshots kept
 */
export function createHistory(limit = 100) {
  /** @type {any[]} */
  let undoStack = [];
  /** @type {any[]} */
  let redoStack = [];
  let current = null;
  let currentJson = null;
  let lastRecordTime = 0;
  let lastWasCoalesced = false;

  const json = (s) => JSON.stringify(s);

  const trim = () => {
    if (undoStack.length > limit) undoStack.splice(0, undoStack.length - limit);
  };

  return {
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    /** The last recorded state (undefined before the first record). */
    current: () => current,
    /**
     * Record a state after a change. `opts.coalesce` (ms) folds the change
     * into the previous undo step when it comes within that window (e.g.
     * typing): undo then jumps back to before the burst started.
     */
    record(next, opts = {}) {
      if (next == null) return;
      const nextJson = json(next);
      if (current === null) {
        current = next;
        currentJson = nextJson;
        lastRecordTime = opts.now ?? Date.now();
        return;
      }
      if (nextJson === currentJson) return;
      const now = opts.now ?? Date.now();
      const coalesceMs = opts.coalesce ?? 0;
      const within = coalesceMs > 0 && now - lastRecordTime < coalesceMs;
      // Coalesce only a continuation of an already-coalesced burst; the first
      // change of a burst pushes its "before" state as the undo step.
      const merged = within && lastWasCoalesced;
      if (!merged) {
        undoStack.push(current);
        trim();
      }
      // A new change always clears the redo branch.
      redoStack = [];
      current = next;
      currentJson = nextJson;
      lastRecordTime = now;
      lastWasCoalesced = within;
    },
    /** Undo: returns the state to restore, or null when there is nothing to undo. */
    undo() {
      if (undoStack.length === 0) return null;
      redoStack.push(current);
      current = undoStack.pop();
      currentJson = json(current);
      lastRecordTime = 0;
      lastWasCoalesced = false;
      return current;
    },
    /** Redo: returns the state to restore, or null. */
    redo() {
      if (redoStack.length === 0) return null;
      undoStack.push(current);
      current = redoStack.pop();
      currentJson = json(current);
      lastRecordTime = 0;
      lastWasCoalesced = false;
      return current;
    },
    clear() {
      undoStack = [];
      redoStack = [];
      current = null;
      currentJson = null;
      lastRecordTime = 0;
    },
  };
}
