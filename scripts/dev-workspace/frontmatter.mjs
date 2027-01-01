// Deterministic page frontmatter emitter — a JavaScript port of
// core/src/frontmatter.rs `emit`, so the generated dev-workspace pages are
// byte-identical to what the core itself writes. Keep in sync with the Rust
// needs_quotes/quote_string/scalar/emit rules; test/dev-workspace.test.ts
// round-trips generated pages through the core to catch drift.

const DEFAULT_FM_ORDER = ["title", "created_at", "updated_at", "created_by", "last_edited_by"];

function needsQuotes(s) {
  if (typeof s !== "string") return false;
  if (s === "") return true;
  if (s.includes(":") || s.includes("#") || s.includes("\n") || s.includes('"')) return true;
  if (" -[{]}*&!|>%@`'".includes(s[0] ?? "")) return true;
  if (s.endsWith(" ")) return true;
  if (["true", "false", "null", "~", "True", "False", "Null", "TRUE", "FALSE", "NULL"].includes(s)) return true;
  if (/^-?\d+$/.test(s)) return true;
  if (/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(s)) return true;
  return false;
}

function quoteString(s) {
  let out = '"';
  for (const c of s) {
    if (c === "\\") out += "\\\\";
    else if (c === '"') out += '\\"';
    else if (c === "\n") out += "\\n";
    else if (c === "\r") out += "\\r";
    else if (c === "\t") out += "\\t";
    else if (/[\u0000-\u001f\u007f]/.test(c)) out += `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`;
    else out += c;
  }
  return out + '"';
}

export function scalar(v) {
  if (typeof v === "string") return needsQuotes(v) ? quoteString(v) : v;
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return String(v);
  if (v === null) return "null";
  return quoteString(String(v));
}

function yamlKey(k) {
  return needsQuotes(k) || k.includes(" ") ? quoteString(k) : k;
}

function isScalar(v) {
  return v === null || typeof v !== "object";
}

/** serde_json's default map is a BTreeMap: object keys are emitted sorted. */
function sortedEntries(obj) {
  return Object.entries(obj).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function emitValueLines(key, v, indent, out) {
  const pad = " ".repeat(indent);
  if (Array.isArray(v)) {
    if (v.length > 0 && v.some((x) => !isScalar(x))) {
      out.push(`${pad}${key}:`);
      for (const item of v) {
        if (item && typeof item === "object" && !Array.isArray(item)) {
          const entries = sortedEntries(item);
          if (entries.length && isScalar(entries[0][1])) {
            const [[k, first], ...rest] = entries;
            out.push(`${pad}  - ${yamlKey(k)}: ${scalar(first)}`);
            for (const [k2, v2] of rest) emitValueLines(yamlKey(k2), v2, indent + 4, out);
          } else {
            out.push(`${pad}  -`);
            if (entries.length) {
              const [[k, first], ...rest] = entries;
              emitValueLines(yamlKey(k), first, indent + 4, out);
              for (const [k2, v2] of rest) emitValueLines(yamlKey(k2), v2, indent + 4, out);
            }
          }
        } else {
          out.push(`${pad}  -`);
          emitValueLines("value", item, indent + 4, out);
        }
      }
    } else if (v.length === 0) {
      out.push(`${pad}${key}: []`);
    } else {
      out.push(`${pad}${key}: [${v.map(scalar).join(", ")}]`);
    }
    return;
  }
  if (v && typeof v === "object") {
    const entries = sortedEntries(v);
    if (entries.length === 0) {
      out.push(`${pad}${key}: {}`);
    } else {
      out.push(`${pad}${key}:`);
      for (const [k, child] of entries) emitValueLines(yamlKey(k), child, indent + 2, out);
    }
    return;
  }
  out.push(`${pad}${key}: ${scalar(v)}`);
}

/** Emit the frontmatter block (including `---` delimiters) for a page. */
export function emitFrontmatter(id, props, preferredOrder = DEFAULT_FM_ORDER) {
  const lines = ["---", `id: ${id}`];
  for (const key of preferredOrder) {
    if (Object.prototype.hasOwnProperty.call(props, key)) emitValueLines(yamlKey(key), props[key], 0, lines);
  }
  for (const [k, v] of sortedEntries(props)) {
    if (preferredOrder.includes(k)) continue;
    emitValueLines(yamlKey(k), v, 0, lines);
  }
  lines.push("---");
  return lines.join("\n") + "\n";
}
