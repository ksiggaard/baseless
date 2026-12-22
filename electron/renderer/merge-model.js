// Pure line-based three-way merge helpers for the in-app conflict editor.
// No DOM or Node APIs so node:test can exercise them directly.

function splitLines(text) {
  return String(text ?? "").match(/[^\n]*\n|[^\n]+$/g) || [];
}

/** Myers line diff -> edit list in forward order: eq / del / ins. */
function diffEdits(a, b) {
  const n = a.length;
  const m = b.length;
  const max = n + m;
  const offset = max;
  const v = new Int32Array(2 * max + 1);
  const trace = [];
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x;
      if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) x = v[offset + k + 1];
      else x = v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[offset + k] = x;
      if (x >= n && y >= m) return backtrack(trace, a, b, d, offset, n, m);
    }
  }
  return [];
}

function backtrack(trace, a, b, d, offset, n, m) {
  const out = [];
  let x = n;
  let y = m;
  for (let dd = d; dd > 0; dd--) {
    const v = trace[dd];
    const k = x - y;
    let prevK;
    if (k === -dd || (k !== dd && v[offset + k - 1] < v[offset + k + 1])) prevK = k + 1;
    else prevK = k - 1;
    const prevX = v[offset + prevK];
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      out.push({ t: "eq", value: a[x - 1] });
      x--; y--;
    }
    if (dd > 0) {
      if (x === prevX) {
        out.push({ t: "ins", value: b[y - 1] });
        y--;
      } else {
        out.push({ t: "del", value: a[x - 1] });
        x--;
      }
    }
  }
  while (x > 0 && y > 0) {
    out.push({ t: "eq", value: a[x - 1] });
    x--; y--;
  }
  while (x > 0) { out.push({ t: "del", value: a[x - 1] }); x--; }
  while (y > 0) { out.push({ t: "ins", value: b[y - 1] }); y--; }
  return out.reverse();
}

/** Changed base ranges replacing base lines with variant lines. */
export function diffHunks(baseLines, variantLines) {
  const edits = diffEdits(baseLines, variantLines);
  const hunks = [];
  let aPos = 0;
  let bPos = 0;
  let cur = null;
  const flush = () => {
    if (!cur) return;
    cur.baseEnd = aPos;
    cur.variantEnd = bPos;
    hunks.push(cur);
    cur = null;
  };
  for (const e of edits) {
    if (e.t === "eq") {
      flush();
      aPos++; bPos++;
    } else {
      if (!cur) cur = { baseStart: aPos, baseEnd: aPos, variantStart: bPos, variantEnd: bPos, lines: [] };
      if (e.t === "del") aPos++;
      else { cur.lines.push(e.value); bPos++; }
    }
  }
  flush();
  return hunks;
}

function applyGroup(baseLines, hunks, start, end) {
  const out = [];
  let pos = start;
  for (const h of hunks) {
    if (h.baseStart > pos) out.push(...baseLines.slice(pos, h.baseStart));
    out.push(...h.lines);
    pos = h.baseEnd;
  }
  if (pos < end) out.push(...baseLines.slice(pos, end));
  return out;
}

function sameLines(a, b) {
  return a.length === b.length && a.every((line, i) => line === b[i]);
}

/**
 * Line-based three-way merge. Returns chunks:
 *   { type: "text", text }
 *   { type: "conflict", id, base, local, remote, baseLines, localLines, remoteLines }
 * Non-overlapping changes are merged automatically; overlapping changes become
 * conflict sections with independent local/remote/both choices.
 */
export function threeWayMerge({ base = "", local = "", remote = "" } = {}) {
  const baseLines = splitLines(base);
  const localLines = splitLines(local);
  const remoteLines = splitLines(remote);
  const localHunks = diffHunks(baseLines, localLines);
  const remoteHunks = diffHunks(baseLines, remoteLines);
  const chunks = [];
  let pos = 0;
  let i = 0;
  let j = 0;
  const pushText = (text) => {
    if (!text) return;
    const last = chunks[chunks.length - 1];
    if (last && last.type === "text") last.text += text;
    else chunks.push({ type: "text", text });
  };
  while (i < localHunks.length || j < remoteHunks.length) {
    const lh = localHunks[i];
    const rh = remoteHunks[j];
    const start = Math.min(lh ? lh.baseStart : Infinity, rh ? rh.baseStart : Infinity);
    if (start > pos) pushText(baseLines.slice(pos, start).join(""));
    let regionEnd = start;
    const localGroup = [];
    const remoteGroup = [];
    for (;;) {
      let progressed = false;
      while (i < localHunks.length) {
        const h = localHunks[i];
        if (h.baseStart === start || h.baseStart < regionEnd) {
          localGroup.push(h); i++;
          regionEnd = Math.max(regionEnd, h.baseEnd);
          progressed = true;
        } else break;
      }
      while (j < remoteHunks.length) {
        const h = remoteHunks[j];
        if (h.baseStart === start || h.baseStart < regionEnd) {
          remoteGroup.push(h); j++;
          regionEnd = Math.max(regionEnd, h.baseEnd);
          progressed = true;
        } else break;
      }
      if (!progressed) break;
    }
    if (localGroup.length && remoteGroup.length) {
      const localResult = applyGroup(baseLines, localGroup, start, regionEnd);
      const remoteResult = applyGroup(baseLines, remoteGroup, start, regionEnd);
      if (sameLines(localResult, remoteResult)) {
        pushText(localResult.join(""));
      } else {
        chunks.push({
          type: "conflict",
          id: 0,
          base: baseLines.slice(start, regionEnd).join(""),
          local: localResult.join(""),
          remote: remoteResult.join(""),
          baseLines: baseLines.slice(start, regionEnd),
          localLines: localResult,
          remoteLines: remoteResult,
        });
      }
    } else if (localGroup.length) {
      pushText(applyGroup(baseLines, localGroup, start, regionEnd).join(""));
    } else {
      pushText(applyGroup(baseLines, remoteGroup, start, regionEnd).join(""));
    }
    pos = regionEnd;
  }
  if (pos < baseLines.length) pushText(baseLines.slice(pos).join(""));
  let nextId = 0;
  for (const c of chunks) if (c.type === "conflict") c.id = nextId++;
  return chunks;
}

export function conflictChunks(chunks) {
  return (chunks || []).filter((c) => c && c.type === "conflict");
}

function withTrailingNewline(s) {
  const text = String(s ?? "");
  return text && !text.endsWith("\n") ? text + "\n" : text;
}

export function renderConflictMarkers(chunk) {
  return `<<<<<<< Local\n${withTrailingNewline(chunk.local)}=======\n${withTrailingNewline(chunk.remote)}>>>>>>> Remote\n`;
}

function bothText(local, remote) {
  const l = String(local ?? "");
  const r = String(remote ?? "");
  if (!l) return r;
  if (!r) return l;
  if (l.endsWith("\n") || l.endsWith("\r")) return l + r;
  return l + "\n" + r;
}

/** Assemble resolved text. Unchosen conflicts render as visible markers. */
export function resolveMergeChunks(chunks, choices = {}) {
  let out = "";
  for (const chunk of chunks || []) {
    if (!chunk || chunk.type === "text") { out += chunk?.text ?? ""; continue; }
    const choice = Array.isArray(choices) ? choices[chunk.id] : choices?.[chunk.id];
    if (choice === "local") out += chunk.local ?? "";
    else if (choice === "remote") out += chunk.remote ?? "";
    else if (choice === "both") out += bothText(chunk.local, chunk.remote);
    else out += renderConflictMarkers(chunk);
  }
  return out;
}

export function hasConflictMarkers(text) {
  const s = String(text ?? "");
  return /^<<<<<<< /m.test(s) || /^>>>>>>> /m.test(s);
}

/** Whether a conflicted file is a good fit for the line-level merge editor.
 *  Database log segments are immutable/checksummed and keep segment-level
 *  choices; deleted sides are handled by Use local/Use remote. */
export function canUseMergeEditor(conflict) {
  if (!conflict || conflict.binary) return false;
  if (conflict.kind === "log") return false;
  if (!conflict.hasLocal || !conflict.hasRemote) return false;
  return typeof conflict.local === "string" && typeof conflict.remote === "string";
}
