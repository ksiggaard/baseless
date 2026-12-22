// Promise wrapper around electron/git-worker.js (Node worker_threads).
// Kept separate from main.js so node:test can exercise real worker jobs.
import { Worker } from "node:worker_threads";

export function runGitJobAsync(workerUrl, workerData) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    let worker;
    try {
      worker = new Worker(workerUrl, { workerData });
    } catch (e) {
      finish({ ok: false, error: String((e && e.message) || e) });
      return;
    }
    worker.once("message", (msg) => {
      if (msg && typeof msg === "object" && Object.prototype.hasOwnProperty.call(msg, "error")) {
        finish({ ok: false, error: String(msg.error) });
      } else if (msg && typeof msg === "object" && Object.prototype.hasOwnProperty.call(msg, "result")) {
        finish(msg.result);
      } else {
        finish({ ok: false, error: "Git worker returned no result" });
      }
    });
    worker.once("error", (err) => finish({ ok: false, error: String((err && err.message) || err) }));
    worker.once("exit", (code) => {
      if (!settled) finish({ ok: false, error: `Git worker exited${code ? ` (${code})` : ""}` });
    });
  });
}
