// Revision history view: commit list, document/row diff rendering and restore.
import { revisionDocumentModel } from "../revision-doc.js";
import { isMermaidLang } from "../mermaid-block.js";
import { formatDateRegional } from "../number-format.js";
import { rowPropertyEntries } from "../properties-model.js";
import { parseLinkLine } from "../link-block.js";
import { parseImageLine } from "../image-block.js";
import type { ElBuilder, IconRenderer } from "./types.js";

export interface RevisionViewContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  render: () => void;
  renderIconEl: IconRenderer;
  showToast: (message: string) => void;
  confirmDialog: (opts: any) => Promise<boolean>;
  currentReadonly: () => boolean;
  defaultTypeIcon: (kind: string, extraClass?: string) => any;
  reload: () => Promise<any>;
  renderInlineHtml: (text: string) => string;
  withGitBusy: (kind: string, label: string, fn: () => Promise<any>) => Promise<any>;
  scheduleMermaidRender: (host: any, text: string, immediate?: boolean) => void;
  highlightCode: (text: string, lang: string) => string;
  assetFileUrl: (rel: string) => string;
}

export function createRevisionViewFeature(ctx: RevisionViewContext) {
  const {
    el, state, api, render, renderIconEl, showToast, confirmDialog, currentReadonly,
    defaultTypeIcon, reload, renderInlineHtml, withGitBusy, scheduleMermaidRender, highlightCode, assetFileUrl,
  } = ctx;
  function pageRepoPath(sel: any) {
    const rel = String(sel?.data?.path || "").replace(/\\/g, "/").replace(/^\/+/, "");
    if (!rel) return null;
    return rel.startsWith("docs/") ? rel : `docs/${rel}`;
  }

  function exitRevisionMode() {
    state.revision = null;
    render();
  }

  /** Enter Revision mode for the current page or database (Git workspaces only). */
  async function openRevisionMode(kind: any, id: any) {
    if (!state.gitStatus || !state.gitStatus.repo) {
      showToast("Revision history is available in Git-hosted workspaces");
      return;
    }
    const sel = state.selection;
    if (!sel || sel.kind !== kind || sel.id !== id || !sel.data) return;
    const row = kind === "page" && sel.data?.row ? sel.data.row : null;
    const rev = {
      kind, id,
      path: kind === "page" ? pageRepoPath(sel) : null,
      tableId: row ? row.table_id : null,
      rowId: row ? row.row_id : null,
      loading: true, error: "", commits: [], selected: "", diff: "", diffLoading: false, diffError: "",
      content: "", contentError: "", previous: null, rowFields: null, rowPreviousFields: null, rowDeleted: false, rowDiff: "",
      viewTab: "diff", restoring: false, diffSeq: 0,
    };
    state.revision = rev;
    render();
    await loadRevisionCommits(rev);
  }

  async function loadRevisionCommits(rev: any) {
    try {
      let r = null;
      if (rev.kind === "page") {
        if (!rev.path) r = { ok: false, error: "This page has no saved file yet" };
        else if (rev.tableId && rev.rowId) r = await api.gitRowHistory?.(rev.path, rev.tableId, rev.rowId);
        else r = await api.gitFileHistory?.(rev.path);
      } else {
        r = await api.gitDatabaseHistory?.(rev.id);
      }
      if (state.revision !== rev) return;
      if (!r || !r.ok) {
        rev.loading = false;
        rev.error = (r && r.error) || "Could not load revision history";
        render();
        return;
      }
      rev.commits = Array.isArray(r.commits) ? r.commits : [];
      rev.loading = false;
      if (rev.commits.length) {
        rev.selected = rev.commits[0].hash;
        render();
        await loadRevisionDiff(rev, rev.selected);
      } else {
        render();
      }
    } catch (e: any) {
      if (state.revision !== rev) return;
      rev.loading = false;
      rev.error = String((e && e.message) || e);
      render();
    }
  }

  async function loadRevisionDiff(rev: any, hash: any) {
    if (state.revision !== rev) return;
    const seq = ++rev.diffSeq;
    rev.selected = hash;
    rev.diff = "";
    rev.diffError = "";
    rev.content = "";
    rev.contentError = "";
    rev.rowFields = null;
    rev.rowPreviousFields = null;
    rev.rowDeleted = false;
    rev.rowDiff = "";
    rev.diffLoading = true;
    render();
    try {
      const isRowPage = rev.kind === "page" && !!(rev.tableId && rev.rowId);
      const diffReq = rev.kind === "page"
        ? api.gitFileDiff?.(rev.path, hash)
        : api.gitDatabaseDiff?.(rev.id, hash);
      const contentReq = rev.kind === "page"
        ? api.gitFileAtCommit?.(rev.path, hash)
        : Promise.resolve(null);
      const rowReq = isRowPage ? api.gitRowAtCommit?.(rev.tableId, rev.rowId, hash) : Promise.resolve(null);
      const rowDiffReq = isRowPage ? api.gitRowDiff?.(rev.tableId, rev.rowId, hash) : Promise.resolve(null);
      const [r, c, row, rowDiff] = await Promise.all([diffReq, contentReq, rowReq, rowDiffReq]);
      if (state.revision !== rev || rev.diffSeq !== seq || rev.selected !== hash) return;
      rev.diffError = r && !r.ok ? ((r && r.error) || "Could not load changes for this commit") : "";
      rev.diff = r && r.ok ? String(r.diff || "") : "";
      rev.contentError = c && !c.ok ? ((c && c.error) || "Could not load this revision") : "";
      rev.content = c && c.ok ? String(c.content || "") : "";
      rev.previous = c && c.ok && c.previous != null ? String(c.previous) : null;
      rev.rowFields = row && row.ok ? (row.fields || {}) : null;
      rev.rowPreviousFields = row && row.ok && row.previous ? (row.previous.fields || {}) : null;
      rev.rowDeleted = !!(row && row.ok && row.deleted);
      rev.rowDiff = rowDiff && rowDiff.ok ? String(rowDiff.diff || "") : "";
      rev.diffLoading = false;
      render();
    } catch (e: any) {
      if (state.revision !== rev || rev.diffSeq !== seq) return;
      rev.diffLoading = false;
      rev.diffError = String((e && e.message) || e);
      render();
    }
  }

  function formatRevisionDate(iso: any) {
    const d = new Date(String(iso || ""));
    if (!Number.isFinite(d.getTime())) return String(iso || "");
    return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function renderRevisionDiff(text: any) {
    const lines = String(text || "").replace(/\n$/, "").split("\n");
    return el("pre", { class: "revision-diff", tabindex: "0" }, ...lines.map((line: any) => {
      let cls = "ctx";
      if (line.startsWith("diff --git ") || line.startsWith("index ") || line.startsWith("--- ") || line.startsWith("+++ ")) cls = "meta";
      else if (line.startsWith("@@")) cls = "hunk";
      else if (line.startsWith("+")) cls = "add";
      else if (line.startsWith("-")) cls = "del";
      return el("span", { class: `revision-diff-line ${cls}` }, line || " ");
    }));
  }

  async function restoreRevision(rev: any, commit: any) {
    if (rev.restoring) return;
    if (rev.kind !== "page" || !rev.path) return;
    if (currentReadonly()) { showToast("This page is read-only"); return; }
    const isRowPage = !!(rev.tableId && rev.rowId);
    const ok = await confirmDialog({
      title: "Restore this version?",
      message: `Replace the current page with the version from ${formatRevisionDate(commit.date)} by ${commit.author || commit.email || "Unknown author"}? Uncommitted changes to this page will be replaced.${isRowPage ? " This restores the page note and header only; database property values are not changed." : ""} You can Sync afterwards to save the restored version in Git.`,
    });
    if (!ok) return;
    rev.restoring = true;
    render();
    const r = await withGitBusy("restore", "Restoring page version", () => api.gitRestoreFile?.(rev.path, commit.hash));
    if (r === null) { rev.restoring = false; render(); return; }
    rev.restoring = false;
    if (!r || !r.ok) {
      showToast(`Could not restore version: ${(r && r.error) || "unknown error"}`);
      render();
      return;
    }
    state.revision = null;
    showToast("Version restored — review the page, then Sync to save it in Git");
    await reload();
  }

  function revisionInline(tag: any, attrs: any, text: any) {
    const node = el(tag, attrs || {});
    node.innerHTML = renderInlineHtml(text || "");
    return node;
  }

  function formatRevisionPropertyValue(entry: any, value: any) {
    if (value == null || value === "") return "—";
    if (typeof value === "boolean") return value ? "✓" : "—";
    if (Array.isArray(value)) return value.length ? value.join(", ") : "—";
    if (typeof value === "object") return JSON.stringify(value);
    if (entry && ["date", "created_time", "last_edited_time"].includes(entry.type)) {
      return formatDateRegional(String(value), state.meta.regional);
    }
    return String(value);
  }

  function sameRevisionValue(a: any, b: any) {
    return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  }

  function revisionRowPropertyChanges(sel: any, rev: any) {
    const defs = rowPropertyEntries(sel.data?.row_properties || []);
    const before = rev.rowPreviousFields || {};
    const after = rev.rowFields || {};
    const changes = [];
    for (const entry of defs) {
      if (entry.show === "hidden") continue;
      const prev = Object.prototype.hasOwnProperty.call(before, entry.name) ? before[entry.name] : null;
      const curr = Object.prototype.hasOwnProperty.call(after, entry.name) ? after[entry.name] : null;
      if (!sameRevisionValue(prev, curr)) {
        changes.push({
          label: entry.label || entry.name,
          before: formatRevisionPropertyValue(entry, prev),
          after: formatRevisionPropertyValue(entry, curr),
        });
      }
    }
    return changes;
  }

  function renderRevisionRowProperties(sel: any, rev: any) {
    if (!sel.data?.row || rev.rowFields == null) return null;
    const defs = rowPropertyEntries(sel.data.row_properties || []).filter((entry: any) => entry.show !== "hidden");
    if (!defs.length) return null;
    const before = rev.rowPreviousFields;
    const props = el("div", { class: "revision-doc-properties" });
    for (const entry of defs) {
      const hasValue = Object.prototype.hasOwnProperty.call(rev.rowFields, entry.name);
      const value = hasValue ? rev.rowFields[entry.name] : null;
      const prev = before && Object.prototype.hasOwnProperty.call(before, entry.name) ? before[entry.name] : null;
      const changed = before != null && !sameRevisionValue(prev, value);
      props.append(el("div", { class: `revision-doc-prop${changed ? " revision-block-changed" : ""}` },
        el("span", { class: "revision-doc-prop-label" }, entry.label || entry.name),
        el("span", { class: "revision-doc-prop-value" }, formatRevisionPropertyValue(entry, value)),
      ));
    }
    return props;
  }

  /** Read-only rendered page, as it looks in the app, for a selected revision.
   *  Blocks added/changed in this commit are softly highlighted. */
  function renderRevisionDocument(sel: any, rev: any) {
    const model = revisionDocumentModel(rev.content || "", rev.previous ?? null);
    const pageTitle = model.meta.title || (sel.data && sel.data.title) || "Untitled";
    const page = el("article", { class: "revision-doc-page" });
    page.append(el("h1", { class: `revision-doc-title${model.titleChanged ? " revision-block-changed" : ""}` }, pageTitle));
    const rowProps = renderRevisionRowProperties(sel, rev);
    if (rowProps) page.append(rowProps);
    if (rev.rowDeleted) page.append(el("p", { class: "revision-doc-empty" }, "This page was deleted in this revision."));
    const blocks = model.blocks || [];
    if (!blocks.length) {
      page.append(el("p", { class: "revision-doc-empty" }, "This page was empty in this revision."));
      return el("div", { class: "revision-document", tabindex: "0" }, page);
    }
    blocks.forEach((b: any, i: any) => {
      const cls = `revision-bk revision-bk-${b.type}${b.changed ? " revision-block-changed" : ""}`;
      const depth = b.depth || 0;
      if (/^h[1-4]$/.test(b.type)) {
        page.append(revisionInline(b.type, { class: cls }, b.text));
      } else if (b.type === "paragraph") {
        page.append(revisionInline("p", { class: cls }, b.text));
      } else if (b.type === "quote") {
        page.append(el("blockquote", { class: cls }, revisionInline("p", {}, b.text)));
      } else if (b.type === "spoiler") {
        page.append(el("div", { class: `${cls} revision-doc-spoiler` }, revisionInline("p", {}, b.text)));
      } else if (b.type === "divider") {
        page.append(el("hr", { class: cls }));
      } else if (b.type === "step") {
        page.append(el("div", { class: `${cls} revision-doc-step` }, "Step break"));
      } else if (b.type === "bullet" || b.type === "numbered" || b.type === "todo") {
        let marker = "•";
        if (b.type === "todo") marker = b.checked ? "☑" : "☐";
        else if (b.type === "numbered") {
          let n = 1;
          for (let j = i - 1; j >= 0 && (blocks[j] as any)?.type === "numbered"; j--) {
            const d = (blocks[j] as any)?.depth || 0;
            if (d < depth) break;
            if (d === depth) n++;
          }
          marker = `${n}.`;
        }
        page.append(el("div", { class: cls, style: depth ? `--revision-indent:${depth * 22}px` : "" },
          el("span", { class: "revision-list-marker" }, marker),
          revisionInline("span", { class: "revision-list-text" }, b.text),
        ));
      } else if (b.type === "code") {
        if (isMermaidLang(b.lang)) {
          const host = el("div", { class: "mermaid-preview" });
          page.append(el("div", { class: `${cls} revision-doc-mermaid` }, host));
          scheduleMermaidRender(host, b.text || "", true);
        } else {
          const pre = el("pre", { class: `${cls} revision-doc-code` });
          const code = el("code");
          try { code.innerHTML = highlightCode(b.text || "", b.lang || ""); } catch { code.textContent = b.text || ""; }
          pre.append(code);
          page.append(pre);
        }
      } else if (b.type === "image") {
        const info = parseImageLine(b.text || "");
        if (info) page.append(el("figure", { class: `${cls} revision-doc-image` }, el("img", { src: assetFileUrl(info.path), alt: info.alt || "", crossorigin: "anonymous" })));
      } else if (b.type === "pagelink") {
        const m = /^\[\[([^\]]+)\]\]$/.exec((b.text || "").trim());
        const target = m ? state.elements.find((e: any) => e.id === m[1]) : null;
        page.append(el("div", { class: `${cls} revision-doc-pagelink` },
          target ? (renderIconEl(target.icon, target.icon_image, { className: "pagelink-block-icon", color: target.icon_color }) || defaultTypeIcon(target.kind || "page", "pagelink-block-icon")) : null,
          el("span", {}, target?.title || m?.[1] || "Missing page"),
        ));
      } else if (b.type === "link") {
        const info = parseLinkLine(b.text || "");
        if (info) page.append(el("div", { class: `${cls} revision-doc-link` },
          el("a", { href: info.url, onclick: (e: any) => { e.preventDefault(); api.openExternal?.(info.url); } }, info.meta?.title || info.url)));
      } else if (b.type === "table") {
        page.append(el("pre", { class: `${cls} revision-doc-table` }, b.text || ""));
      } else {
        page.append(revisionInline("p", { class: cls }, b.text || ""));
      }
    });
    return el("div", { class: "revision-document", tabindex: "0" }, page);
  }

  function renderRevisionView(sel: any) {
    const rev = state.revision;
    const isPage = rev.kind === "page";
    const title = isPage ? (sel.data?.title || "Untitled") : (sel.data?.name || "Untitled database");
    const header = el("div", { class: "revision-head" },
      el("div", {},
        el("h1", { class: "revision-title" }, isPage ? "Revision history" : "Database history"),
        el("p", { class: "revision-sub" }, `${title} · commits from this workspace's Git history`),
      ),
      el("button", { class: "small-btn", type: "button", onclick: exitRevisionMode }, `Back to ${isPage ? "page" : "database"}`),
    );
    let body;
    if (rev.loading) {
      body = el("div", { class: "revision-state" }, el("span", { class: "git-spinner", "aria-hidden": "true" }), "Loading history…");
    } else if (rev.error) {
      body = el("div", { class: "revision-state error" },
        el("span", {}, rev.error),
        el("button", { class: "small-btn", type: "button", onclick: () => { rev.loading = true; rev.error = ""; render(); loadRevisionCommits(rev); } }, "Try again"),
      );
    } else if (!rev.commits.length) {
      body = el("div", { class: "revision-state" }, isPage
        ? "No commits have changed this page yet. Save and Sync it first, then come back to see its history."
        : "No commits have changed this database yet.");
    } else {
      const selected = rev.commits.find((c: any) => c.hash === rev.selected) || null;
      const listEl = el("div", { class: "revision-list", role: "listbox", "aria-label": "Revision history" },
        ...rev.commits.map((c: any) => {
          const active = c.hash === rev.selected;
          return el("button", {
            class: `revision-item${active ? " active" : ""}`, type: "button", role: "option", "aria-selected": active ? "true" : "false",
            onclick: () => { if (!active) loadRevisionDiff(rev, c.hash); },
          },
            el("div", { class: "revision-item-top" },
              el("span", { class: "revision-subject" }, c.subject || "(no message)"),
              el("span", { class: "revision-hash" }, String(c.hash || "").slice(0, 7)),
            ),
            el("div", { class: "revision-meta" }, `${c.author || c.email || "Unknown author"} · ${formatRevisionDate(c.date)}`),
          );
        }),
      );
      const detail = el("div", { class: "revision-detail" });
      if (selected) {
        const isRowPage = isPage && !!(rev.tableId && rev.rowId);
        const canRestore = isPage && (!isRowPage || selected.pageChanged !== false);
        const restoreBtn = canRestore ? el("button", {
          class: "welcome-btn primary revision-restore-btn", type: "button",
          disabled: rev.restoring || currentReadonly() ? "" : null,
          title: currentReadonly() ? "This page is read-only"
            : isRowPage ? "Restore this page note/header version (database property values are not changed)"
            : "Replace the current page with this version",
          onclick: () => restoreRevision(rev, selected),
        }, rev.restoring ? "Restoring…" : "Restore this version") : null;
        const tabs = isPage ? el("div", { class: "revision-tabs", role: "tablist", "aria-label": "Revision view" },
          ...["document", "diff"].map((tab: any) => el("button", {
            class: `revision-tab${rev.viewTab === tab ? " active" : ""}`, type: "button", role: "tab",
            "aria-selected": rev.viewTab === tab ? "true" : "false",
            onclick: () => { if (rev.viewTab !== tab) { rev.viewTab = tab; render(); } },
          }, tab === "document" ? "Document" : "Changes")),
        ) : null;
        let viewBody;
        if (rev.diffLoading) {
          viewBody = el("div", { class: "revision-state" }, el("span", { class: "git-spinner", "aria-hidden": "true" }),
            isPage && rev.viewTab === "document" ? "Loading document…" : "Loading changes…");
        } else if (isPage && rev.viewTab === "document") {
          viewBody = rev.contentError
            ? el("div", { class: "revision-state error" }, rev.contentError)
            : renderRevisionDocument(sel, rev);
        } else if (isRowPage) {
          const wrap = el("div", { class: "revision-diff-view" });
          if (rev.diffError) wrap.append(el("div", { class: "revision-state error" }, rev.diffError));
          const rowChanges = rev.rowFields != null ? revisionRowPropertyChanges(sel, rev) : [];
          if (rowChanges.length) {
            wrap.append(el("div", { class: "revision-row-changes" },
              el("div", { class: "revision-row-changes-title" }, "Page properties"),
              ...rowChanges.map((ch: any) => el("div", { class: "revision-row-change" },
                el("span", { class: "revision-row-change-label" }, ch.label),
                el("span", { class: "revision-row-change-before" }, ch.before),
                el("span", { class: "revision-row-change-arrow" }, "→"),
                el("span", { class: "revision-row-change-after" }, ch.after),
              )),
            ));
          }
          if (rev.diff.trim()) {
            wrap.append(el("div", { class: "revision-row-changes-title" }, "Page changes"), renderRevisionDiff(rev.diff));
          }
          if (rev.rowDiff.trim()) {
            wrap.append(el("details", { class: "revision-raw-details" },
              el("summary", {}, "Database change details"),
              renderRevisionDiff(rev.rowDiff),
            ));
          }
          if (!wrap.childNodes.length) wrap.append(el("div", { class: "revision-state" }, "No changes to show for this commit."));
          viewBody = wrap;
        } else {
          viewBody = rev.diffError
            ? el("div", { class: "revision-state error" }, rev.diffError)
            : rev.diff.trim() ? renderRevisionDiff(rev.diff)
            : el("div", { class: "revision-state" }, "No textual changes to show for this commit.");
        }
        detail.append(
          el("div", { class: "revision-detail-head" },
            el("div", {},
              el("div", { class: "revision-detail-subject" }, selected.subject || "(no message)"),
              el("div", { class: "revision-detail-meta" }, `${selected.author || selected.email || "Unknown author"} · ${formatRevisionDate(selected.date)} · ${String(selected.hash || "").slice(0, 10)}`),
            ),
            restoreBtn,
          ),
          !isPage ? el("div", { class: "form-hint revision-readonly-note" }, "Database history is read-only: Baseless keeps database changes as a continuing history rather than saved snapshots, so a whole database cannot be restored from an old commit. Open the database page to restore its notes.") : null,
          tabs,
          viewBody,
        );
      } else {
        detail.append(el("div", { class: "revision-state" }, "Select a commit to see its changes."));
      }
      body = el("div", { class: "revision-layout" }, listEl, detail);
    }
    return el("main", { class: "main revision-main" }, el("div", { class: "revision-wrap" }, header, body));
  }
  return {
    exitRevisionMode, openRevisionMode, loadRevisionCommits, loadRevisionDiff, restoreRevision,
    renderRevisionView, renderRevisionDocument, renderRevisionDiff, renderRevisionRowProperties,
  };
}
