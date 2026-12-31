// Fuzzy matching helpers for the Ctrl/Cmd+P finder.

const WORD_CHAR = /[a-z0-9]/;

function isWordStart(lower, idx) {
  if (idx <= 0) return true;
  return !WORD_CHAR.test(lower[idx - 1] || "");
}

/**
 * Score a title/query pair (case-insensitive).
 * - Exact title match: 200.
 * - Whole-query substring: 100, +40 prefix, +20 word-start.
 * - Otherwise, all query chars in order (subsequence): up to ~40, penalised
 *   for gaps/leading chars and rewarded for consecutive runs.
 * @returns {{score:number, positions:number[]} | null}
 */
export function fuzzyScore(query, text) {
  const q = String(query || "").trim().toLowerCase();
  const t = String(text || "");
  if (!q) return null;
  const tl = t.toLowerCase();
  if (q === tl) {
    const positions = [];
    for (let i = 0; i < tl.length; i++) positions.push(i);
    return { score: 200, positions };
  }
  const idx = tl.indexOf(q);
  if (idx >= 0) {
    const positions = [];
    for (let i = idx; i < idx + q.length; i++) positions.push(i);
    const start = idx === 0;
    const word = isWordStart(tl, idx);
    return { score: 100 + (start ? 40 : 0) + (word ? 20 : 0), positions };
  }
  // Subsequence match.
  const positions = [];
  let ti = 0;
  let gaps = 0;
  let runs = 0;
  let last = -1;
  for (let qi = 0; qi < q.length; qi++) {
    const ch = q[qi];
    let found = -1;
    for (let i = ti; i < tl.length; i++) {
      if (tl[i] === ch) { found = i; break; }
    }
    if (found < 0) return null;
    if (last >= 0) {
      const gap = found - last - 1;
      if (gap > 0) gaps += gap;
      else runs += 1;
    }
    positions.push(found);
    last = found;
    ti = found + 1;
  }
  const wordBonus = isWordStart(tl, positions[0] || 0) ? 4 : 0;
  const score = Math.max(1, 40 - gaps - Math.max(0, positions[0] || 0) + Math.min(12, runs * 2) + wordBonus);
  return { score: Math.min(99, score), positions };
}

function scoreTitleTokens(query, title) {
  const tokens = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  if (tokens.length === 1) return fuzzyScore(tokens[0], title);
  const positions = new Set();
  let total = 0;
  for (const token of tokens) {
    const m = fuzzyScore(token, title);
    if (!m) return null;
    total += m.score;
    for (const p of m.positions) positions.add(p);
  }
  const tl = String(title || "").toLowerCase();
  const q = tokens.join(" ");
  if (tl === q) total += 200;
  else total += 20 * (tokens.length - 1);
  return { score: total, positions: [...positions].sort((a, b) => a - b) };
}

/**
 * Re-rank backend hits by title fuzzy score, then backend score (including
 * recent/favorite boosts), then title. Each returned hit is a copy with
 * `matchPositions` (title match positions, empty when the title doesn't match).
 * Options: `{ recentIds?: string[], favoriteIds?: string[] }`.
 */
export function rankResults(query, hits, options = {}) {
  const q = String(query || "").trim();
  const recentList = Array.isArray(options.recentIds) ? options.recentIds : [];
  const favoriteList = Array.isArray(options.favoriteIds) ? options.favoriteIds : [];
  const recentSet = new Set(recentList);
  const favoriteSet = new Set(favoriteList);
  const out = (hits || []).map((hit) => {
    const m = q ? scoreTitleTokens(q, hit.title || "") : null;
    const recentIdx = q ? recentList.indexOf(hit.id) : -1;
    const recentBoost = recentIdx >= 0 ? Math.max(0, 30 - recentIdx * 4) : 0;
    const favoriteBoost = q && (favoriteSet.has(hit.id) || hit.favorite) ? 20 : 0;
    return {
      ...hit,
      titleScore: m ? m.score : null,
      matchPositions: m ? m.positions : [],
      rankBoost: recentBoost + favoriteBoost,
    };
  });
  if (!q) return out;
  out.sort((a, b) => {
    const at = a.titleScore != null ? 0 : 1;
    const bt = b.titleScore != null ? 0 : 1;
    if (at !== bt) return at - bt;
    if (a.titleScore != null && b.titleScore != null && a.titleScore !== b.titleScore) return b.titleScore - a.titleScore;
    const as = (Number(a.score) || 0) + (Number(a.rankBoost) || 0);
    const bs = (Number(b.score) || 0) + (Number(b.rankBoost) || 0);
    if (as !== bs) return bs - as;
    return String(a.title || "").localeCompare(String(b.title || ""));
  });
  return out;
}

/** Split text into plain/matched segments for all query tokens (case-insensitive). */
export function highlightMatchSegments(text, query) {
  const str = String(text || "");
  const tokens = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!str || !tokens.length) return [{ text: str, match: false }];
  const lower = str.toLowerCase();
  const matched = new Set();
  for (const token of tokens) {
    if (!token) continue;
    let from = 0;
    while (from <= lower.length - token.length) {
      const idx = lower.indexOf(token, from);
      if (idx < 0) break;
      for (let i = idx; i < idx + token.length; i++) matched.add(i);
      from = idx + Math.max(1, token.length);
    }
  }
  if (!matched.size) return [{ text: str, match: false }];
  const out = [];
  let buf = "";
  let inMatch = false;
  const flush = () => {
    if (!buf) return;
    out.push({ text: buf, match: inMatch });
    buf = "";
  };
  for (let i = 0; i < str.length; i++) {
    const isMatch = matched.has(i);
    if (isMatch !== inMatch) { flush(); inMatch = isMatch; }
    buf += str[i];
  }
  flush();
  return out;
}

/** Order empty-query suggestions: recents first, then favorites, then the rest. */
export function orderEmptyHits(hits, options = {}) {
  const list = Array.isArray(hits) ? hits : [];
  const recentIds = Array.isArray(options.recentIds) ? options.recentIds : [];
  const favoriteIds = Array.isArray(options.favoriteIds) ? options.favoriteIds : [];
  const out = [];
  const used = new Set();
  const push = (hit) => {
    if (!hit || used.has(hit)) return;
    used.add(hit);
    out.push(hit);
  };
  // Recent entries are ordered most-recent first in recentIds; keep that order.
  for (const id of recentIds) push(list.find((h) => h && h.id === id));
  for (const id of favoriteIds) push(list.find((h) => h && h.id === id));
  for (const hit of list) if (hit && hit.favorite) push(hit);
  for (const hit of list) push(hit);
  return out.map((hit) => ({ ...hit }));
}
