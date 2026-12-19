// Fuzzy matching helpers for the Ctrl/Cmd+P finder.

/**
 * Score a title against a query (case-insensitive).
 * - Whole-query substring: score 100 (+20 if the match starts a word).
 * - Otherwise, all query chars in order (subsequence): score up to ~40 minus gaps.
 * @returns {{score:number, positions:number[]} | null}
 */
export function fuzzyScore(query, text) {
  const q = String(query || "").trim().toLowerCase();
  const t = String(text || "");
  if (!q) return null;
  const tl = t.toLowerCase();
  const idx = tl.indexOf(q);
  if (idx >= 0) {
    const wordStart = idx === 0 || !/[a-z0-9]/.test(tl[idx - 1]);
    const positions = [];
    for (let i = idx; i < idx + q.length; i++) positions.push(i);
    return { score: 100 + (wordStart ? 20 : 0), positions };
  }
  // Subsequence match.
  const positions = [];
  let ti = 0;
  let gaps = 0;
  let last = -1;
  for (let qi = 0; qi < q.length; qi++) {
    const ch = q[qi];
    let found = -1;
    for (let i = ti; i < tl.length; i++) {
      if (tl[i] === ch) { found = i; break; }
    }
    if (found < 0) return null;
    if (last >= 0 && found - last > 1) gaps += found - last - 1;
    positions.push(found);
    last = found;
    ti = found + 1;
  }
  const score = Math.max(1, 40 - gaps - Math.max(0, positions[0] || 0));
  return { score, positions };
}

/**
 * Re-rank backend hits by title fuzzy score, then backend score, then title.
 * Each returned hit is a copy with `matchPositions` (title match positions,
 * empty when the title doesn't match).
 */
export function rankResults(query, hits) {
  const q = String(query || "").trim();
  const out = (hits || []).map((hit) => {
    const m = q ? fuzzyScore(q, hit.title || "") : null;
    return { ...hit, titleScore: m ? m.score : null, matchPositions: m ? m.positions : [] };
  });
  if (!q) return out;
  out.sort((a, b) => {
    const at = a.titleScore != null ? 0 : 1;
    const bt = b.titleScore != null ? 0 : 1;
    if (at !== bt) return at - bt;
    if (a.titleScore != null && b.titleScore != null && a.titleScore !== b.titleScore) return b.titleScore - a.titleScore;
    const as = Number(a.score) || 0, bs = Number(b.score) || 0;
    if (as !== bs) return bs - as;
    return String(a.title || "").localeCompare(String(b.title || ""));
  });
  return out;
}
