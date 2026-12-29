// Synchronous Git job dispatcher executed inside the worker thread started by
// electron/git-worker.js. Keeping slow git commands (network sync, history,
// etc.) here means Electron's main process stays responsive.
import * as git from "./git-workspace.js";

export function runGitJob(op, { root, args } = {}) {
  const a = args && typeof args === "object" ? args : {};
  switch (op) {
    case "test":
      return git.testGitConnection(root);
    case "auto-check":
      return git.checkRemoteUpdate(root);
    case "auto-sync":
      return git.autoSyncWorkspace(root);
    case "media-ignore":
      return git.syncMediaGitIgnore(root, a.exclude === true);
    case "init": {
      git.initGitWorkspace(root, a);
      let pushError = null;
      if (a.remoteUrl) {
        try {
          const pushed = git.pushWorkspace(root);
          if (!pushed.ok) pushError = pushed.error || "push failed";
        } catch (e) {
          pushError = String((e && e.message) || e);
        }
      }
      return { ok: true, pushError, status: git.gitStatus(root) };
    }
    case "clone":
      return git.cloneGitWorkspace(a);
    case "pull":
      return git.pullWorkspace(root);
    case "push":
      return git.pushWorkspace(root);
    case "sync":
      return git.syncWorkspace(root);
    case "branches":
      return { ok: true, branches: git.listBranches(root) };
    case "create-branch":
      return git.createBranch(root, a.name);
    case "checkout-branch":
      return git.checkoutBranch(root, a.name);
    case "merge-branch":
      return git.mergeBranch(root, a.name);
    case "close-branch":
      return git.closeBranch(root, a.name);
    case "conflicts":
      return { ok: true, conflicts: git.listConflicts(root) };
    case "resolve-conflict":
      return git.resolveConflict(root, a);
    case "abort-merge":
      return git.abortMerge(root);
    case "file-history":
      return { ok: true, commits: git.listFileHistory(root, a.path) };
    case "file-diff":
      return { ok: true, diff: git.fileCommitDiff(root, a.path, a.hash) };
    case "file-at-commit":
      return {
        ok: true,
        content: git.fileAtCommit(root, a.path, a.hash),
        previous: git.previousFileAtCommit(root, a.path, a.hash),
      };
    case "restore-file":
      return git.restoreFileVersion(root, a.path, a.hash);
    case "database-history":
      return { ok: true, commits: git.listDatabaseHistory(root, a.tableId) };
    case "database-diff":
      return { ok: true, diff: git.databaseCommitDiff(root, a.tableId, a.hash) };
    case "row-history":
      return { ok: true, commits: git.listRowHistory(root, a) };
    case "row-at-commit":
      return { ok: true, ...git.rowAtCommit(root, a.tableId, a.rowId, a.hash) };
    case "row-diff":
      return { ok: true, diff: git.rowCommitDiff(root, a.tableId, a.rowId, a.hash) };
    default:
      throw new Error(`unknown Git job: ${op}`);
  }
}
