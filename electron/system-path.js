// Optional extra PATH for GUI launches (notably macOS apps opened from
// Finder/Dock, which do not inherit the login shell PATH). `BASELESS_SYSTEM_PATH`
// is prepended to PATH for external tools spawned by Baseless without exposing
// a modified PATH to every other app on the system.
import { delimiter } from "node:path";

export function withSystemPath(env = process.env) {
  const out = { ...env };
  const extra = typeof env.BASELESS_SYSTEM_PATH === "string" ? env.BASELESS_SYSTEM_PATH.trim() : "";
  if (!extra) return out;
  const seen = new Set();
  const parts = [];
  for (const chunk of [extra, env.PATH || ""]) {
    for (const part of String(chunk).split(delimiter)) {
      if (!part || seen.has(part)) continue;
      seen.add(part);
      parts.push(part);
    }
  }
  out.PATH = parts.join(delimiter);
  return out;
}

/** Mutate `env.PATH` in place; returns the resulting PATH. */
export function applySystemPath(env = process.env) {
  const next = withSystemPath(env);
  if (next.PATH !== undefined) env.PATH = next.PATH;
  return env.PATH || "";
}
