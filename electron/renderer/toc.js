// Pure helpers for the page table-of-contents rail.

const LEVELS = { h1: 1, h2: 2, h3: 3, h4: 4 };

/**
 * Headings from the editor block list, in order. Skips empty/whitespace text.
 * @returns {{uid: any, level: number, text: string}[]}
 */
export function extractHeadings(blocks) {
  const out = [];
  for (const b of blocks || []) {
    const level = LEVELS[b?.type];
    if (!level) continue;
    const text = String(b.text || "").trim();
    if (!text) continue;
    out.push({ uid: b.__uid, level, text });
  }
  return out;
}

/**
 * Index of the last heading whose top is at or above `thresholdY` (in the same
 * coordinate space); -1 when the first heading hasn't reached it.
 * @param {number[]} tops ascending heading tops
 */
export function activeHeadingIndex(tops, thresholdY) {
  let idx = -1;
  for (let i = 0; i < (tops || []).length; i++) {
    if (tops[i] <= thresholdY) idx = i;
    else break;
  }
  return idx;
}
