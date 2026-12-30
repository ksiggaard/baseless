import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launchApp, type AppSession } from "./harness.ts";

let app: AppSession;
before(async () => { app = await launchApp(); });
after(async () => { await app?.close(); });

test("app boots into a fresh workspace with home and sidebar", async () => {
  const text = await app.bodyText();
  assert.match(text, /Welcome to Baseless/);
  assert.match(text, /New page/);
  assert.deepEqual(app.errors, []);
});
