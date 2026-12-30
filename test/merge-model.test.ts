import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { threeWayMerge, resolveMergeChunks, hasConflictMarkers, conflictChunks, canUseMergeEditor } from "../electron/renderer/merge-model.js";
import { readRendererSource } from "./renderer-source.ts";

const textOf = (chunks: any[], choices: Record<number, "local" | "remote" | "both"> = {}) =>
  resolveMergeChunks(chunks, choices);

test("three-way merge auto-merges non-overlapping edits", () => {
  const chunks = threeWayMerge({
    base: "one\ntwo\nthree\nfour\nfive\n",
    local: "ONE\ntwo\nthree\nfour\nfive\n",
    remote: "one\ntwo\nthree\nfour\nFIVE\n",
  });
  assert.equal(conflictChunks(chunks).length, 0);
  assert.equal(textOf(chunks), "ONE\ntwo\nthree\nfour\nFIVE\n");
});

test("overlapping edits become a conflict section with local, base and remote text", () => {
  const chunks = threeWayMerge({
    base: "a\nb\nc\n",
    local: "a\nLOCAL\nc\n",
    remote: "a\nREMOTE\nc\n",
  });
  const conflicts = conflictChunks(chunks);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0]!.local, "LOCAL\n");
  assert.equal(conflicts[0]!.remote, "REMOTE\n");
  assert.equal(conflicts[0]!.base, "b\n");
  assert.equal(textOf(chunks, { 0: "local" }), "a\nLOCAL\nc\n");
  assert.equal(textOf(chunks, { 0: "remote" }), "a\nREMOTE\nc\n");
  assert.equal(textOf(chunks, { 0: "both" }), "a\nLOCAL\nREMOTE\nc\n");
  // Unresolved conflicts render as Git-style markers in the editable preview.
  const withMarkers = textOf(chunks);
  assert.match(withMarkers, /^<<<<<<< Local$/m);
  assert.match(withMarkers, /^=======$/m);
  assert.match(withMarkers, /^>>>>>>> Remote$/m);
  assert.equal(hasConflictMarkers(withMarkers), true);
  assert.equal(hasConflictMarkers(textOf(chunks, { 0: "both" })), false);
});

test("identical edits on both sides resolve without conflict; insert/insert conflicts", () => {
  const same = threeWayMerge({
    base: "a\nb\nc\n",
    local: "a\nSAME\nc\n",
    remote: "a\nSAME\nc\n",
  });
  assert.equal(conflictChunks(same).length, 0);
  assert.equal(textOf(same), "a\nSAME\nc\n");

  const inserts = threeWayMerge({
    base: "a\nb\n",
    local: "a\nX\nb\n",
    remote: "a\nY\nb\n",
  });
  assert.equal(conflictChunks(inserts).length, 1);
  assert.equal(textOf(inserts, { 0: "both" }), "a\nX\nY\nb\n");
});

test("delete/modify conflicts and add/add conflicts are represented as conflict sections", () => {
  const del = threeWayMerge({
    base: "a\nb\nc\n",
    local: "a\nc\n",
    remote: "a\nB\nc\n",
  });
  const c = conflictChunks(del);
  assert.equal(c.length, 1);
  assert.equal(c[0]!.local, "");
  assert.equal(c[0]!.remote, "B\n");
  assert.equal(c[0]!.base, "b\n");
  assert.equal(textOf(del, { 0: "local" }), "a\nc\n");
  assert.equal(textOf(del, { 0: "remote" }), "a\nB\nc\n");

  const add = threeWayMerge({ base: "", local: "L\n", remote: "R\n" });
  assert.equal(conflictChunks(add).length, 1);
  assert.equal(textOf(add, { 0: "both" }), "L\nR\n");
});

test("multiple conflict sections keep independent choices and auto-merged changes", () => {
  const base = "a\nb\nc\nd\ne\nf\ng\n";
  const local = "a\nL1\nc\nL2\ne\nf\ng\n";
  const remote = "a\nR1\nc\nR2\ne\nf\nR3\n";
  const chunks = threeWayMerge({ base, local, remote });
  const conflicts = conflictChunks(chunks);
  assert.equal(conflicts.length, 2);
  const result = textOf(chunks, { [conflicts[0]!.id]: "remote", [conflicts[1]!.id]: "both" });
  assert.equal(result, "a\nR1\nc\nL2\nR2\ne\nf\nR3\n");
});

test("both-text joins without gluing lines and markers are detected in frontmatter or body", () => {
  const chunks = threeWayMerge({ base: "x", local: "LEFT", remote: "RIGHT" });
  assert.equal(textOf(chunks, { 0: "both" }), "LEFT\nRIGHT");
  assert.equal(hasConflictMarkers("---\n<<<<<<< HEAD\ntitle: a\n=======\ntitle: b\n>>>>>>> origin/main\n---\n"), true);
  assert.equal(hasConflictMarkers("---\ntitle: a\n---\n<<<<<<< not-a-marker\n"), true);
  assert.equal(hasConflictMarkers("# Normal page\n\nText"), false);
});

test("merge editor is offered for text page/workspace conflicts, not logs, binaries or deleted sides", () => {
  assert.equal(canUseMergeEditor({ kind: "page", hasLocal: true, hasRemote: true, local: "a", remote: "b" }), true);
  assert.equal(canUseMergeEditor({ kind: "workspace", hasLocal: true, hasRemote: true, local: "{}", remote: "{}" }), true);
  assert.equal(canUseMergeEditor({ kind: "log", hasLocal: true, hasRemote: true, local: "a", remote: "b" }), false);
  assert.equal(canUseMergeEditor({ kind: "binary", binary: true, hasLocal: true, hasRemote: true, local: null, remote: null }), false);
  assert.equal(canUseMergeEditor({ kind: "page", hasLocal: false, hasRemote: true, local: null, remote: "b" }), false);
  assert.equal(canUseMergeEditor(null), false);
});

test("the app imports the merge editor and documents its per-section controls", () => {
  const app = readRendererSource();
  const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
  assert.match(app + gitView, /merge-model\.js/);
  assert.match(app + gitView, /Merge editor/);
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  assert.match(guide, /Merge editor/);
  assert.match(guide, /Use both/);
});
