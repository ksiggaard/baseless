import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { friendlyGitError } from "../electron/git-workspace.js";
import { readRendererSource } from "./renderer-source.ts";

test("HTTPS 'Repository not found' explains private-repo auth and suggests credential helpers or SSH", () => {
  const msg = friendlyGitError(
    "remote: Repository not found.\nfatal: repository 'https://github.com/me/private.git/' not found",
    { auth: "https", remoteUrl: "https://github.com/me/private.git" },
  );
  assert.match(msg, /private/i);
  assert.match(msg, /gh auth setup-git/);
  assert.match(msg, /SSH/);
  // Original git error is preserved beneath the guidance.
  assert.match(msg, /remote: Repository not found/);
});

test("SSH not-found and publickey errors point at access and key selection", () => {
  const notFound = friendlyGitError("ERROR: Repository not found.", {
    auth: "ssh", remoteUrl: "git@github.com:me/private.git",
  });
  assert.match(notFound, /SSH key/i);
  assert.match(notFound, /set the SSH private key path/i);
  const explicit = friendlyGitError("ERROR: Repository not found.", {
    auth: "ssh", remoteUrl: "git@github.com:me/private.git", sshKeyPath: "~/.ssh/id_ed25519",
  });
  assert.match(explicit, /this SSH key is registered/i);
  const denied = friendlyGitError("git@github.com: Permission denied (publickey).", { auth: "ssh" });
  assert.match(denied, /SSH authentication failed/i);
});

test("HTTPS terminal-prompt failure is explained and unrelated errors are unchanged", () => {
  const msg = friendlyGitError("fatal: could not read Username for 'https://github.com': terminal prompts disabled", { auth: "https" });
  assert.match(msg, /private/i);
  assert.match(msg, /gh auth setup-git/);
  assert.equal(friendlyGitError("fatal: not a git repository", { auth: "https" }), "fatal: not a git repository");
  assert.equal(friendlyGitError("", { auth: "ssh" }), "");
});

test("the Git setup dialog and bundled guide mention private-repository authentication", () => {
  const app = readRendererSource();
  const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  for (const text of [app + gitView, guide]) {
    assert.match(text, /gh auth setup-git/);
    assert.match(text, /private repositor/i);
  }
});
