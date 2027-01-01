import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  blockMarkdownForContainer, typedContainerConversion, typedContainerForEdit,
} from "../electron/renderer/typed-container-model.js";

const B = (type: string, text = "", extra: any = {}) => ({ type, text, ...extra });
let uid = 0;
const withUid = (blocks: any[]) => blocks.map((b) => ({ __uid: ++uid, ...b }));
const opts = () => ({ newUid: () => ++uid });

test("blockMarkdownForContainer serializes text, lists, code and dividers as markdown lines", () => {
  assert.equal(blockMarkdownForContainer(B("paragraph", "hello")), "hello");
  assert.equal(blockMarkdownForContainer(B("h2", "Next slide")), "## Next slide");
  assert.equal(blockMarkdownForContainer(B("bullet", "one")), "- one");
  assert.equal(blockMarkdownForContainer(B("bullet", "nested", { depth: 1 })), "  - nested");
  assert.equal(blockMarkdownForContainer(B("numbered", "first")), "1. first");
  assert.equal(blockMarkdownForContainer(B("todo", "done", { checked: true })), "- [x] done");
  assert.equal(blockMarkdownForContainer(B("quote", "q")), "> q");
  assert.equal(blockMarkdownForContainer(B("code", "x = 1", { lang: "py" })), "```py\nx = 1\n```");
  assert.equal(blockMarkdownForContainer(B("divider", "")), "---");
  assert.equal(blockMarkdownForContainer(B("step", "")), "+++");
});

test("typing ::: box … ::: in the editor converts the range into a real box", () => {
  // This is the user's slide: typed `::: box` header, bullets, typed `:::` closer.
  const blocks = withUid([
    B("h2", "Next slide"),
    B("paragraph", "::: box"),
    B("bullet", "Add bullet points or images"),
    B("bullet", "Consecutive images become an image grid"),
    B("paragraph", ":::"),
  ]);
  const closer = blocks[4]!;
  const res = typedContainerConversion(closer, blocks, opts());
  assert.ok(res, "conversion happened");
  assert.equal(res.start, 1);
  assert.equal(res.end, 4);
  assert.deepEqual(res.replacement.map((b: any) => b.type), ["bullet", "bullet"], "delimiter paragraphs are gone");
  assert.deepEqual(res.replacement.map((b: any) => b.text), ["Add bullet points or images", "Consecutive images become an image grid"]);
  assert.equal(res.replacement[0].box_group, res.replacement[1].box_group, "both bullets share one box group");
  assert.ok(res.replacement[0].box_group);
  assert.equal(res.replacement[0].box_variant, "note");
  assert.equal(res.replacement[0].box_title, "");
  assert.equal(res.focusUid, res.replacement[1].__uid, "focus lands on the last block inside the box");
  // The rest of the slide is not part of the replacement range.
  // (Apply the replacement to confirm the surrounding blocks stay put.)
  const next = [...blocks.slice(0, res.start), ...res.replacement, ...blocks.slice(res.end + 1)];
  assert.deepEqual(next.map((b: any) => b.text), ["Next slide", "Add bullet points or images", "Consecutive images become an image grid"]);
  assert.equal(next.length, 3);
});

test("typed ::: box supports variant and title, and an empty box", () => {
  const blocks = withUid([B("paragraph", "::: box tip Good to know"), B("paragraph", "Body"), B("paragraph", ":::")]);
  const res = typedContainerConversion(blocks[2], blocks, opts())!;
  assert.equal(res.replacement.length, 1);
  assert.equal(res.replacement[0].text, "Body");
  assert.equal(res.replacement[0].box_variant, "tip");
  assert.equal(res.replacement[0].box_title, "Good to know");
  assert.ok(res.replacement[0].box_group);

  const empty = withUid([B("paragraph", "::: box warn"), B("paragraph", ":::")]);
  const emptyRes = typedContainerConversion(empty[1], empty, opts())!;
  assert.equal(emptyRes.replacement.length, 1, "an empty box keeps an editable block");
  assert.equal(emptyRes.replacement[0].type, "paragraph");
  assert.equal(emptyRes.replacement[0].text, "");
  assert.equal(emptyRes.replacement[0].box_variant, "warn");
  assert.ok(emptyRes.replacement[0].box_group);
});

test("typing ::: columns with ::: column sections converts into columns with weights", () => {
  const blocks = withUid([
    B("paragraph", "::: columns"),
    B("paragraph", "::: column"),
    B("paragraph", "left"),
    B("paragraph", ":::"),
    B("paragraph", "::: column 2"),
    B("paragraph", "right"),
    B("paragraph", ":::"),
    B("paragraph", ":::"),
  ]);
  const res = typedContainerConversion(blocks[7], blocks, opts())!;
  assert.ok(res);
  assert.equal(res.start, 0);
  assert.equal(res.end, 7);
  assert.deepEqual(res.replacement.map((b: any) => b.text), ["left", "right"]);
  assert.equal(res.replacement[0].columns, 2);
  assert.equal(res.replacement[0].column, 0);
  assert.equal(res.replacement[1].column, 1);
  assert.equal(res.replacement[0].column_weight, 1);
  assert.equal(res.replacement[1].column_weight, 2);
  assert.equal(res.replacement[0].column_group, res.replacement[1].column_group);
  assert.ok(res.replacement[0].column_group);
});

test("nested typed containers convert (box inside a column)", () => {
  const blocks = withUid([
    B("paragraph", "::: columns"),
    B("paragraph", "::: column"),
    B("paragraph", "::: box success Cheap"),
    B("bullet", "Fast"),
    B("paragraph", ":::"),
    B("paragraph", ":::"),
    B("paragraph", "::: column"),
    B("paragraph", "Plain"),
    B("paragraph", ":::"),
    B("paragraph", ":::"),
  ]);
  const res = typedContainerConversion(blocks[9], blocks, opts())!;
  assert.ok(res);
  assert.equal(res.start, 0);
  assert.equal(res.end, 9);
  assert.equal(res.replacement.length, 2);
  assert.equal(res.replacement[0].text, "Fast");
  assert.equal(res.replacement[0].columns, 2);
  assert.equal(res.replacement[0].column, 0);
  assert.equal(res.replacement[0].box_variant, "success");
  assert.equal(res.replacement[0].box_title, "Cheap");
  assert.ok(res.replacement[0].box_group && res.replacement[0].box_group !== res.replacement[0].column_group);
  assert.equal(res.replacement[1].text, "Plain");
  assert.equal(res.replacement[1].column, 1);
  assert.equal(res.replacement[1].box_group, undefined);
});

test("typedContainerConversion only fires on a closing ::: line and leaves malformed text alone", () => {
  const blocks = withUid([B("paragraph", "::: box"), B("paragraph", "body"), B("paragraph", "not a closer")]);
  assert.equal(typedContainerConversion(blocks[2], blocks, opts()), null, "not a closer");
  const noHeader = withUid([B("paragraph", "just text"), B("paragraph", ":::")]);
  assert.equal(typedContainerConversion(noHeader[1], noHeader, opts()), null, "no opener");
  const loneColumn = withUid([B("paragraph", "::: column"), B("paragraph", "text"), B("paragraph", ":::")]);
  assert.equal(typedContainerConversion(loneColumn[2], loneColumn, opts()), null, "a lone column section without ::: columns is not a container");
  const unclosed = withUid([B("paragraph", "text"), B("paragraph", ":::")]);
  assert.equal(typedContainerConversion(unclosed[1], unclosed, opts()), null);
});

test("editing any block of a typed skeleton converts once the range is valid (fill-in-the-blank flow)", () => {
  // The user's flow: pre-typed skeleton lines, then typed content into the
  // middle blocks ("Column 2") — the range becomes valid without touching the
  // closing ::: line itself.
  const blocks = withUid([
    B("h2", "Slide Three"),
    B("paragraph", "::: columns"),
    B("paragraph", "::: column"),
    B("paragraph", "column"),
    B("paragraph", ":::"),
    B("paragraph", "::: column 2"),
    B("paragraph", "Column 2"),
    B("paragraph", ":::"),
    B("paragraph", ":::"),
  ]);
  const res = typedContainerForEdit(blocks[6], blocks, opts())!;
  assert.ok(res, "editing the content inside the typed skeleton converts the whole range");
  assert.equal(res.start, 1);
  assert.equal(res.end, 8);
  assert.deepEqual(res.replacement.map((b: any) => b.text), ["column", "Column 2"]);
  assert.equal(res.replacement[0].columns, 2);
  assert.equal(res.replacement[1].column_weight, 2);
  // Editing the header after the closer was pre-typed also converts.
  const late = withUid([
    B("paragraph", "::: box tip Late"),
    B("paragraph", "body"),
    B("paragraph", ":::"),
  ]);
  const lateRes = typedContainerForEdit(late[0], late, opts())!;
  assert.ok(lateRes);
  assert.equal(lateRes.replacement[0].box_title, "Late");
  // Editing a block that is not inside any valid typed container does nothing.
  const outside = withUid([B("paragraph", "plain"), B("paragraph", "text"), B("paragraph", ":::")]);
  assert.equal(typedContainerForEdit(outside[0], outside, opts()), null);
  // A slide divider stops the forward scan (a closer on the next slide is unrelated).
  const across = withUid([B("paragraph", "::: box"), B("divider", ""), B("paragraph", "x"), B("paragraph", ":::")]);
  assert.equal(typedContainerForEdit(across[0], across, opts()), null);
});

test("the block editor input handler wires typed container conversion", () => {
  const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
  assert.match(blockRowView, /typedContainerForEdit/);
  assert.match(blockRowView, /const converted = typedContainerForEdit\(/);
  // After converting the range it splices the replacement in and re-renders + focuses.
  assert.match(blockRowView, /blocks\.splice\([^)]*converted\.start[^)]*\)/);
});
