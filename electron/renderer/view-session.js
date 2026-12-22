// View selection mode for databases (ADR-0017). In a writable, unlocked
// workspace selecting a view persists it via set_view. In a read-only
// workspace or a locked database, selecting a saved view must still work as a
// session-only view switch without attempting a write.

/** "persist" when set_view is allowed, else "session". */
export function viewSelectionMode(opts) {
  const o = opts || {};
  return o.readonly || o.locked ? "session" : "persist";
}

/** Extra `table` request params for a session-only view selection. An
 *  explicit viewId: null asks the core for All rows without clearing the
 *  persisted active view. */
export function tableLoadParams(state) {
  if (!state || !state.sessionView) return {};
  return { viewId: state.activeViewId ?? null };
}
