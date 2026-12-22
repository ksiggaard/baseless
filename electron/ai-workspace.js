// Workspace AI files, local chats and per-user client memory.
//
// Workspace-level AI instructions/memory/skills live in `<root>/ai/` and sync
// with Git. Local chat transcripts live in `<root>/.baseless/ai/chats.json`
// which is never tracked by Git. Client memory belongs to this installation
// and is stored outside the workspace in userData.
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const WORKSPACE_INSTRUCTIONS_REL = "ai/instructions.md";
export const WORKSPACE_MEMORY_REL = "ai/memory.md";
export const WORKSPACE_SKILLS_REL = "ai/skills";
export const LOCAL_CHATS_REL = ".baseless/ai/chats.json";

export function slugifySkillName(name) {
  const slug = String(name ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug || "skill";
}

function readText(file) {
  try { return readFileSync(file, "utf8"); } catch { return ""; }
}

function writeAtomic(file, text, mode) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, text, mode ? { mode } : undefined);
  renameSync(tmp, file);
}

export function assertWorkspaceWritable(root) {
  if (!root) throw new Error("no workspace open");
  let meta = null;
  try { meta = JSON.parse(readFileSync(join(root, "workspace.json"), "utf8")); } catch { meta = null; }
  if (meta && meta.readonly === true) throw new Error("workspace is read-only");
}

export function readWorkspaceAi(root) {
  if (!root) return { instructions: "", memory: "", skills: [] };
  const instructions = readText(join(root, WORKSPACE_INSTRUCTIONS_REL));
  const memory = readText(join(root, WORKSPACE_MEMORY_REL));
  const skillsDir = join(root, WORKSPACE_SKILLS_REL);
  const skills = [];
  try {
    for (const ent of readdirSync(skillsDir, { withFileTypes: true })) {
      if (!ent.isFile() || !ent.name.endsWith(".md")) continue;
      const slug = ent.name.slice(0, -3);
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) continue;
      const raw = readText(join(skillsDir, ent.name));
      const m = /^# ([^\n]+)\r?\n+/.exec(raw);
      const name = m ? m[1].trim() : slug.replace(/-/g, " ");
      const content = m ? raw.slice(m[0].length) : raw;
      skills.push({ slug, name, content });
    }
  } catch { /* no skills folder yet */ }
  skills.sort((a, b) => a.name.localeCompare(b.name));
  return { instructions, memory, skills };
}

export function writeWorkspaceInstructions(root, content) {
  assertWorkspaceWritable(root);
  writeAtomic(join(root, WORKSPACE_INSTRUCTIONS_REL), String(content ?? ""));
  return readWorkspaceAi(root);
}

export function writeWorkspaceMemory(root, content) {
  assertWorkspaceWritable(root);
  writeAtomic(join(root, WORKSPACE_MEMORY_REL), String(content ?? ""));
  return readWorkspaceAi(root);
}

export function saveWorkspaceSkill(root, { name, content = "", previousSlug = "" } = {}) {
  assertWorkspaceWritable(root);
  const cleanName = String(name ?? "").trim();
  if (!cleanName) throw new Error("skill name is required");
  const slug = slugifySkillName(cleanName);
  const body = String(content ?? "").trim();
  const text = `# ${cleanName}\n\n${body}${body ? "\n" : ""}`;
  const skillsDir = join(root, WORKSPACE_SKILLS_REL);
  writeAtomic(join(skillsDir, `${slug}.md`), text);
  const prev = String(previousSlug ?? "").trim();
  if (prev && prev !== slug && /^[a-z0-9][a-z0-9-]{0,63}$/.test(prev)) {
    try { unlinkSync(join(skillsDir, `${prev}.md`)); } catch { /* already gone */ }
  }
  return { slug, name: cleanName, content: body };
}

export function deleteWorkspaceSkill(root, slug) {
  assertWorkspaceWritable(root);
  const safe = String(slug ?? "").trim();
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(safe)) throw new Error("invalid skill");
  rmSync(join(root, WORKSPACE_SKILLS_REL, `${safe}.md`), { force: true });
  return readWorkspaceAi(root);
}

export function readClientMemory(file) {
  return file ? readText(file) : "";
}

export function writeClientMemory(file, content) {
  writeAtomic(file, String(content ?? ""), 0o600);
  return String(content ?? "");
}

function normalizeChat(c) {
  if (!c || typeof c !== "object" || typeof c.id !== "string" || !c.id) return null;
  const messages = Array.isArray(c.messages)
    ? c.messages.filter((m) => m && typeof m === "object" && typeof m.role === "string")
    : [];
  return {
    id: c.id,
    title: typeof c.title === "string" && c.title.trim() ? c.title : "New chat",
    createdAt: typeof c.createdAt === "string" ? c.createdAt : new Date().toISOString(),
    updatedAt: typeof c.updatedAt === "string" ? c.updatedAt : new Date().toISOString(),
    messages,
  };
}

export function readAiChats(root) {
  if (!root) return [];
  try {
    const raw = JSON.parse(readFileSync(join(root, LOCAL_CHATS_REL), "utf8"));
    return Array.isArray(raw) ? raw.map(normalizeChat).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function writeAiChats(root, chats) {
  if (!root) throw new Error("no workspace open");
  const safe = Array.isArray(chats) ? chats.map(normalizeChat).filter(Boolean) : [];
  writeAtomic(join(root, LOCAL_CHATS_REL), JSON.stringify(safe, null, 2) + "\n", 0o600);
  return safe;
}
