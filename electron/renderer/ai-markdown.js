// Safe, dependency-free Markdown -> HTML for assistant chat messages.
// Raw HTML is always escaped; only http(s)/mailto links become anchors.

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  if (/^(https?:|mailto:)/i.test(s)) return s;
  if (/^baseless:\/\/(page|database)\/[A-Za-z0-9_-]+$/i.test(s)) return s;
  return null;
}

function renderInline(text, allowLinks = true) {
  const placeholders = [];
  const put = (html) => {
    const token = `\u0000${placeholders.length}\u0000`;
    placeholders.push(html);
    return token;
  };
  let s = String(text ?? "");
  // Inline code spans first so their contents are never treated as markup.
  s = s.replace(/(`+)([\s\S]*?)\1/g, (_, _ticks, code) => put(`<code>${escapeHtml(String(code).trim())}</code>`));
  if (allowLinks) {
    s = s.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^)]*\))+)(?:\s+"[^"]*")?\)/g, (_, label, url) => {
      const href = safeUrl(url);
      const labelHtml = renderInline(label, false);
      if (!href) return put(labelHtml);
      return put(`<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${labelHtml}</a>`);
    });
    s = s.replace(/<(https?:\/\/[^\s<>]+)>/gi, (_, url) => put(`<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a>`));
  }
  s = escapeHtml(s);
  s = s.replace(/~~([\s\S]+?)~~/g, "<del>$1</del>");
  s = s.replace(/\*\*\*([\s\S]+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  s = s.replace(/\*\*([\s\S]+?)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/__([\s\S]+?)__/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*(?!\s)([\s\S]+?)(?<!\s)\*(?!\*)/g, "$1<em>$2</em>");
  s = s.replace(/(^|[^_\w])_(?!\s)([\s\S]+?)(?<!\s)_(?![\w])/g, "$1<em>$2</em>");
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => placeholders[Number(i)] ?? "");
  return s;
}

function inlineWithBreaks(text) {
  return renderInline(text).replace(/\n/g, "<br>");
}

function matchListItem(line) {
  const m = /^([ \t]*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
  if (!m) return null;
  const indent = m[1].replace(/\t/g, "    ").length;
  const ordered = /\d/.test(m[2]);
  const number = ordered ? parseInt(m[2], 10) : 1;
  let text = m[3];
  let task = false;
  let checked = false;
  const tm = /^\[([ xX])\]\s+(.*)$/.exec(text);
  if (tm && !ordered) {
    task = true;
    checked = tm[1].toLowerCase() === "x";
    text = tm[2];
  }
  return { indent, ordered, number, task, checked, text };
}

function parseList(lines, start, baseIndent, ordered) {
  const tag = ordered ? "ol" : "ul";
  const first = matchListItem(lines[start]);
  const startAttr = ordered && first && first.number !== 1 ? ` start="${first.number}"` : "";
  let html = `<${tag}${startAttr}>`;
  let i = start;
  while (i < lines.length) {
    const m = matchListItem(lines[i]);
    if (!m || m.indent !== baseIndent || m.ordered !== ordered) break;
    const taskPrefix = m.task ? `<span class="ai-md-check" aria-hidden="true">${m.checked ? "☑" : "☐"}</span> ` : "";
    const cls = m.task ? " class=\"ai-md-task\"" : "";
    html += `<li${cls}>${taskPrefix}${renderInline(m.text)}`;
    i++;
    // Nested list items are consumed as children of this item.
    while (i < lines.length) {
      const nm = matchListItem(lines[i]);
      if (!nm || nm.indent <= baseIndent) break;
      const nested = parseList(lines, i, nm.indent, nm.ordered);
      html += nested.html;
      i = nested.next;
    }
    html += "</li>";
    // Blank lines between same-level list items are allowed.
    while (i < lines.length && lines[i].trim() === "") {
      const nextM = matchListItem(lines[i + 1] || "");
      if (nextM && nextM.indent === baseIndent && nextM.ordered === ordered) i++;
      else break;
    }
  }
  html += `</${tag}>`;
  return { html, next: i };
}

function isTableSeparator(line) {
  const cells = splitTableRow(line);
  return cells.length >= 1 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function splitTableRow(line) {
  let s = String(line || "").trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map((c) => c.trim());
}

function tableAligns(separatorLine) {
  return splitTableRow(separatorLine).map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    if (left) return "left";
    return "";
  });
}

function isTableStart(lines, i) {
  if (i + 1 >= lines.length) return false;
  const header = lines[i] || "";
  if (!header.includes("|")) return false;
  return isTableSeparator(lines[i + 1] || "");
}

function isBlockStart(lines, i) {
  const line = lines[i] ?? "";
  if (/^\s{0,3}(`{3,}|~{3,})/.test(line)) return true;
  if (/^\s{0,3}#{1,6}\s+/.test(line)) return true;
  if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) return true;
  if (/^\s{0,3}>\s?/.test(line)) return true;
  if (matchListItem(line)) return true;
  if (isTableStart(lines, i)) return true;
  return false;
}

export function renderAiMarkdown(markdown) {
  const src = String(markdown ?? "").replace(/\r\n?/g, "\n");
  const lines = src.split("\n");
  let out = "";
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") { i++; continue; }

    // Fenced code block.
    const fence = /^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)?.*$/.exec(line);
    if (fence) {
      const marker = fence[1][0];
      const len = fence[1].length;
      const lang = String(fence[2] || "").trim();
      const body = [];
      i++;
      const closeRe = new RegExp(`^\\s{0,3}${marker}{${len},}\\s*$`);
      while (i < lines.length && !closeRe.test(lines[i])) body.push(lines[i++]);
      if (i < lines.length && closeRe.test(lines[i])) i++;
      const langAttr = lang ? ` data-lang="${escapeHtml(lang)}"` : "";
      const cls = lang ? ` class="language-${escapeHtml(lang)}"` : "";
      out += `<pre class="ai-md-code"${langAttr}><code${cls}>${escapeHtml(body.join("\n"))}</code></pre>`;
      continue;
    }

    // Heading.
    const heading = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      out += `<h${level}>${renderInline(heading[2])}</h${level}>`;
      i++;
      continue;
    }

    // Horizontal rule.
    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      out += "<hr>";
      i++;
      continue;
    }

    // Blockquote (recursive blocks inside).
    if (/^\s{0,3}>\s?/.test(line)) {
      const inner = [];
      while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
        inner.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
        i++;
      }
      out += `<blockquote>${renderAiMarkdown(inner.join("\n"))}</blockquote>`;
      continue;
    }

    // Pipe table.
    if (isTableStart(lines, i)) {
      const headers = splitTableRow(line);
      const aligns = tableAligns(lines[i + 1]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() !== "" && lines[i].includes("|")) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      const cellAttr = (idx) => (aligns[idx] ? ` style="text-align:${aligns[idx]}"` : "");
      out += `<div class="ai-md-table-wrap"><table><thead><tr>${headers.map((c, idx) => `<th${cellAttr(idx)}>${renderInline(c)}</th>`).join("")}</tr></thead><tbody>`;
      for (const row of rows) {
        out += `<tr>${headers.map((_, idx) => `<td${cellAttr(idx)}>${renderInline(row[idx] ?? "")}</td>`).join("")}</tr>`;
      }
      out += "</tbody></table></div>";
      continue;
    }

    // Lists (nested recursively).
    const item = matchListItem(line);
    if (item) {
      const list = parseList(lines, i, item.indent, item.ordered);
      out += list.html;
      i = list.next;
      continue;
    }

    // Paragraph.
    const para = [];
    while (i < lines.length && lines[i].trim() !== "" && !isBlockStart(lines, i)) {
      para.push(lines[i]);
      i++;
    }
    if (para.length) {
      out += `<p>${inlineWithBreaks(para.join("\n"))}</p>`;
    } else {
      // Safety progress for any unexpected line.
      out += `<p>${inlineWithBreaks(line)}</p>`;
      i++;
    }
  }
  return out;
}
