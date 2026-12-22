import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  WORKSPACE_INSTRUCTIONS_REL,
  WORKSPACE_MEMORY_REL,
  LOCAL_CHATS_REL,
  slugifySkillName,
  readWorkspaceAi,
  writeWorkspaceInstructions,
  writeWorkspaceMemory,
  saveWorkspaceSkill,
  deleteWorkspaceSkill,
  readClientMemory,
  writeClientMemory,
  readAiChats,
  writeAiChats,
} from "../electron/ai-workspace.js";
import { gitAvailable, initGitWorkspace } from "../electron/git-workspace.js";

function tmpWorkspace(readonly = false) {
  const root = mkdtempSync(join(tmpdir(), "baseless-ai-ws-"));
  mkdirSync(join(root, "docs"), { recursive: true });
  mkdirSync(join(root, "log"), { recursive: true });
  writeFileSync(join(root, "workspace.json"), JSON.stringify({ name: "AI Test", readonly }, null, 2));
  return root;
}

test("workspace AI instructions, memory and skills live in the workspace ai/ folder", () => {
  const root = tmpWorkspace();
  try {
    const empty = readWorkspaceAi(root);
    assert.deepEqual(empty, { instructions: "", memory: "", skills: [] });
    writeWorkspaceInstructions(root, "Use British spelling.");
    writeWorkspaceMemory(root, "The client is Acme.");
    assert.equal(readFileSync(join(root, WORKSPACE_INSTRUCTIONS_REL), "utf8"), "Use British spelling.");
    assert.equal(readFileSync(join(root, WORKSPACE_MEMORY_REL), "utf8"), "The client is Acme.");
    assert.equal(slugifySkillName("Client Follow-ups!"), "client-follow-ups");
    saveWorkspaceSkill(root, { name: "Client Follow-ups", content: "Always list next steps." });
    const ws = readWorkspaceAi(root);
    assert.equal(ws.instructions, "Use British spelling.");
    assert.equal(ws.memory, "The client is Acme.");
    assert.equal(ws.skills.length, 1);
    assert.equal(ws.skills[0]!.slug, "client-follow-ups");
    assert.equal(ws.skills[0]!.name, "Client Follow-ups");
    assert.match(ws.skills[0]!.content, /Always list next steps/);
    const renamed = saveWorkspaceSkill(root, { name: "Meeting Notes", content: "Summarise decisions.", previousSlug: "client-follow-ups" });
    assert.equal(renamed.slug, "meeting-notes");
    assert.equal(existsSync(join(root, "ai/skills/client-follow-ups.md")), false);
    assert.equal(readWorkspaceAi(root).skills[0]!.name, "Meeting Notes");
    deleteWorkspaceSkill(root, "meeting-notes");
    assert.equal(readWorkspaceAi(root).skills.length, 0);
    assert.throws(() => deleteWorkspaceSkill(root, "../evil"), /invalid skill/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("workspace AI files respect read-only workspaces; chats and client memory stay local", () => {
  const root = tmpWorkspace(true);
  try {
    assert.throws(() => writeWorkspaceInstructions(root, "x"), /read-only/);
    assert.throws(() => writeWorkspaceMemory(root, "x"), /read-only/);
    assert.throws(() => saveWorkspaceSkill(root, { name: "x", content: "y" }), /read-only/);
    const chats = [{ id: "c1", title: "Hello", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", messages: [{ role: "user", content: "Hi" }] }];
    writeAiChats(root, chats);
    assert.equal(existsSync(join(root, LOCAL_CHATS_REL)), true);
    assert.equal(existsSync(join(root, "ai/chats.json")), false);
    assert.equal(readAiChats(root)[0]!.messages[0]!.content, "Hi");
    const clientFile = join(root, "client-memory.md");
    writeClientMemory(clientFile, "Prefers concise answers.");
    assert.equal(readClientMemory(clientFile), "Prefers concise answers.");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Git sync can share AI instructions, memory and skills without committing local chats", { skip: !gitAvailable() }, () => {
  const root = tmpWorkspace();
  try {
    writeFileSync(join(root, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: Home\n---\n# Home\n");
    writeWorkspaceInstructions(root, "Workspace instructions");
    writeWorkspaceMemory(root, "Workspace memory");
    saveWorkspaceSkill(root, { name: "Research", content: "Cite sources." });
    writeAiChats(root, [{ id: "c1", title: "Private", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", messages: [] }]);
    initGitWorkspace(root, {});
    const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split(/\r?\n/);
    assert.ok(tracked.includes("ai/instructions.md"), "instructions are syncable");
    assert.ok(tracked.includes("ai/memory.md"), "workspace memory is syncable");
    assert.ok(tracked.includes("ai/skills/research.md"), "skills are syncable");
    assert.ok(!tracked.some((f) => f.startsWith(".baseless/")), "local chats are never tracked");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
