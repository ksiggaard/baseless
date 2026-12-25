// Convert GitHub-flavored Markdown pipe tables in AI-written page markdown
// into Baseless's fenced `table` JSON block format so they render and edit as
// proper interactive table blocks.
import { createTable, serializeTable, setCellText, toggleHeaderRow } from "./table-block.js";

function splitRow(line) {
  let s = String(line ?? "").trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\" && s[i + 1] === "|") { cur += "|"; i++; continue; }
    if (ch === "|") { cells.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function isDelimiterRow(line) {
  const cells = splitRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c.trim()));
}

/** Replace Markdown pipe tables with proper Baseless table blocks. */
export function convertMarkdownTables(markdown, { max = 12 } = {}) {
  const source = String(markdown ?? "").replace(/\r\n?/g, "\n");
  const lines = source.split("\n");
  const out = [];
  let count = 0;
  const limit = Math.max(1, Math.min(50, Number.isFinite(Number(max)) ? Math.trunc(Number(max)) : 12));
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence) {
      const marker = fence[1][0];
      const len = fence[1].length;
      const closeRe = new RegExp(`^\\s*${marker}{${len},}\\s*$`);
      out.push(line);
      i++;
      while (i < lines.length) {
        out.push(lines[i]);
        if (closeRe.test(lines[i])) { i++; break; }
        i++;
      }
      continue;
    }
    if (count < limit && line.includes("|") && i + 1 < lines.length && isDelimiterRow(lines[i + 1])) {
      const header = splitRow(line);
      const delim = splitRow(lines[i + 1]);
      if (header.length > 0 && delim.length === header.length) {
        const rows = [];
        let j = i + 2;
        while (j < lines.length) {
          const l = lines[j];
          if (!l.trim() || !l.includes("|") || isDelimiterRow(l)) break;
          const cells = splitRow(l);
          rows.push(Array.from({ length: header.length }, (_, k) => cells[k] ?? ""));
          j++;
        }
        let model = createTable(rows.length + 1, header.length);
        model = toggleHeaderRow(model);
        const set = (rowIdx, colIdx, text) => {
          const row = model.rows[rowIdx];
          const col = model.columns[colIdx];
          if (!row || !col || !text) return;
          model = setCellText(model, row.id, col.key, text);
        };
        header.forEach((cell, c) => set(0, c, cell));
        rows.forEach((cells, r) => cells.forEach((cell, c) => set(r + 1, c, cell)));
        out.push("```table", serializeTable(model), "```");
        count++;
        i = j;
        continue;
      }
    }
    out.push(line);
    i++;
  }
  return { markdown: out.join("\n"), count };
}
