import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

test("Git workspaces expose revision mode with history, diffs and page restore", () => {
  const app = readRendererSource();
  const pageMenu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
  const revisionView = readFileSync(new URL("../electron/renderer/features/revision-view.ts", import.meta.url), "utf8");
  const renderer = app + pageMenu + revisionView;
  const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

  for (const fn of ["renderRevisionView", "renderRevisionDocument", "openRevisionMode", "exitRevisionMode", "loadRevisionCommits", "loadRevisionDiff", "restoreRevision"]) {
    assert.ok(renderer.includes(fn), `renderer should include ${fn}`);
  }
  for (const call of ["api.gitFileHistory", "api.gitFileDiff", "api.gitFileAtCommit", "api.gitRestoreFile", "api.gitDatabaseHistory", "api.gitDatabaseDiff", "api.gitRowHistory", "api.gitRowAtCommit", "api.gitRowDiff"]) {
    assert.ok(renderer.includes(call), `renderer should call ${call}`);
  }
  for (const cls of ["revision-layout", "revision-list", "revision-diff", "revision-document", "revision-doc-page", "revision-doc-properties", "revision-row-changes", "revision-block-changed", "revision-tabs", "revision-restore-btn"]) {
    assert.ok(renderer.includes(cls), `renderer should render .${cls}`);
  }
  assert.match(renderer, /Restore this version/);
  assert.match(renderer, /revisionDocumentModel/);
  assert.match(renderer, /Revision history/);
  assert.match(renderer, /Exit revision history/);
  assert.doesNotMatch(renderer, /page-history-btn/);
  assert.match(preload, /gitFileHistory:/);
  assert.match(preload, /gitFileDiff:/);
  assert.match(preload, /gitFileAtCommit:/);
  assert.match(preload, /gitRestoreFile:/);
  assert.match(preload, /gitDatabaseHistory:/);
  assert.match(preload, /gitRowHistory:/);
  assert.match(preload, /gitRowAtCommit:/);
  assert.match(preload, /gitRowDiff:/);
  assert.match(preload, /gitDatabaseDiff:/);
  for (const channel of ["git:file-history", "git:file-diff", "git:file-at-commit", "git:restore-file", "git:database-history", "git:database-diff", "git:row-history", "git:row-at-commit", "git:row-diff"]) {
    assert.ok(main.includes(channel), `main.js should handle ${channel}`);
  }
  for (const cls of [".revision-layout", ".revision-diff-line.add", ".revision-diff-line.del", ".revision-item.active", ".revision-document", ".revision-doc-page", ".revision-doc-properties", ".revision-row-changes", ".revision-block-changed", ".revision-tab.active"]) {
    assert.ok(css.includes(cls), `styles.css should style ${cls}`);
  }
  assert.match(guide, /Revision history/);
  assert.match(guide, /Restore this version/);
  assert.match(guide, /Database history/);
  assert.match(guide, /Document/);
  assert.match(guide, /read-only/i);
  assert.match(guide, /conflict markers/i);
  assert.match(guide, /Row properties|property values|properties alongside/i);
  assert.match(revisionView, /viewTab: "diff"/);
  assert.match(readme, /restore an older version|revision history/i);
});
