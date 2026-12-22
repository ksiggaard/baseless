// Worker-thread entry point for slow/synchronous Git operations. The worker
// may block on spawnSync while Electron's main thread keeps handling windows,
// IPC and repaints.
import { parentPort, workerData } from "node:worker_threads";
import { runGitJob } from "./git-jobs.js";

try {
  const result = runGitJob(workerData && workerData.op, {
    root: workerData && workerData.root,
    args: (workerData && workerData.args) || {},
  });
  parentPort.postMessage({ result });
} catch (e) {
  parentPort.postMessage({ error: String((e && e.message) || e) });
} finally {
  parentPort.close();
}
