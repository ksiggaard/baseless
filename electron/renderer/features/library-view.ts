// Library view (flat pages/databases list + optional AI workspace tab).
// Pure model imports; DOM/state/API callbacks are injected from the app shell.
import {
  libraryTabs, libraryFilters, sortLibraryElements, filterLibraryElements, formatLibraryDate,
} from "../library-model.js";
import { isElementPrivate } from "../workspace-ui.js";
import type { ElBuilder, IconRenderer } from "./types.js";

export interface LibraryAiWorkspace {
  readonly?: boolean;
  skills?: Array<Record<string, any>>;
  instructions?: string;
  memory?: string;
  clientMemory?: string;
  [key: string]: unknown;
}

export interface LibraryViewState {
  ai: {
    prefs: { enabled: boolean };
    workspace: LibraryAiWorkspace;
  };
  library: {
    tab: string;
    filter: string;
    query: string;
    elements: Array<Record<string, any>>;
  };
}

export interface LibraryViewContext {
  el: ElBuilder;
  state: LibraryViewState;
  render: () => void;
  workspaceReadonly: () => boolean;
  api: {
    aiWorkspaceSave?: (kind: string, payload: Record<string, unknown>) => Promise<any>;
    aiWorkspaceDeleteSkill?: (slug: string) => Promise<any>;
  };
  showToast: (message: string) => void;
  confirmDialog: (opts: Record<string, unknown>) => Promise<boolean>;
  renderIconEl: IconRenderer;
  defaultTypeIcon: (kind: string, extraClass?: string) => any;
  openElement: (kind: string, id: string, opts?: Record<string, unknown>) => Promise<unknown>;
}

function renderLibraryAiWorkspace(ctx: LibraryViewContext): any {
  const { el, state, workspaceReadonly, api, showToast, confirmDialog, render } = ctx;
  const ws = state.ai.workspace || {};
  const ro = workspaceReadonly() || !!ws.readonly;
  const skills = Array.isArray(ws.skills) ? ws.skills : [];
  const saveKind = async (kind: string, content: string, label: string) => {
    let r: any = null;
    try { r = await api.aiWorkspaceSave?.(kind, { content }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) { showToast(`Could not save ${label}: ${(r && r.error) || "unknown error"}`); return; }
    if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
    showToast(`${label} saved`);
    render();
  };
  const makeArea = (placeholder: string, value: string, rows = 5, disabled = false) => {
    const ta = el("textarea", { class: "form-input ai-workspace-text", rows: String(rows), placeholder, disabled: disabled ? "" : null });
    ta.value = value || "";
    return ta;
  };
  const block = (title: string, tag: string, tagClass: string, placeholder: string, value: string, kind: string, label: string, rows = 5, disabled = false) => {
    const ta = makeArea(placeholder, value, rows, disabled);
    return el("div", { class: "ai-workspace-block" },
      el("div", { class: "ai-workspace-block-head" },
        el("strong", {}, title),
        el("span", { class: `ai-sync-tag ${tagClass}` }, tag),
      ),
      ta,
      el("div", { class: "ai-workspace-block-actions" },
        disabled ? el("span", { class: "form-hint" }, "Workspace is read-only") : el("button", { class: "small-btn primary", type: "button", onclick: () => saveKind(kind, ta.value, label) }, `Save ${label}`),
      ),
    );
  };

  const skillCards = skills.map((skill) => {
    const isDraft = !skill.slug;
    const nameInput = el("input", { class: "form-input ai-skill-name", type: "text", placeholder: "Skill name", value: skill.name || "", disabled: ro ? "" : null });
    const contentInput = makeArea("When to use this skill and how to do it…", String(skill.content || ""), 4, ro);
    const saveSkill = async () => {
      let r: any = null;
      try {
        r = await api.aiWorkspaceSave?.("skill", { name: nameInput.value, content: contentInput.value, previousSlug: isDraft ? "" : skill.slug });
      } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) { showToast(`Could not save skill: ${(r && r.error) || "unknown error"}`); return; }
      if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
      showToast("Skill saved");
      render();
    };
    const removeSkill = async () => {
      if (isDraft) {
        state.ai.workspace.skills = skills.filter((s) => s !== skill);
        render();
        return;
      }
      const ok = await confirmDialog({
        title: `Delete skill “${skill.name || skill.slug}”?`,
        message: "This removes the skill file from the workspace ai/skills folder. Sync with Git to share the removal.",
        confirmLabel: "Delete skill",
      });
      if (!ok) return;
      let r: any = null;
      try { r = await api.aiWorkspaceDeleteSkill?.(String(skill.slug)); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) { showToast(`Could not delete skill: ${(r && r.error) || "unknown error"}`); return; }
      if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
      showToast("Skill deleted");
      render();
    };
    return el("div", { class: `ai-skill-card${isDraft ? " draft" : ""}` },
      el("div", { class: "ai-skill-head" },
        nameInput,
        ro ? null : el("button", { class: "small-btn", type: "button", onclick: removeSkill }, isDraft ? "Remove" : "Delete"),
      ),
      contentInput,
      ro ? null : el("div", { class: "ai-skill-actions" },
        el("button", { class: "small-btn primary", type: "button", onclick: saveSkill }, "Save skill"),
      ),
    );
  });

  return el("section", { class: "ai-workspace-card library-ai-card" },
    el("div", { class: "ai-workspace-head" },
      el("div", {},
        el("h2", { class: "library-ai-heading" }, "AI workspace"),
        el("p", { class: "form-hint" }, "Workspace instructions, memory and skills live in the workspace's ai/ folder and sync with Git. Chats are saved on this computer and never synced to Git; messages are sent to your selected AI provider while you chat."),
      ),
      el("span", { class: `ai-status-pill${state.ai.prefs.enabled ? " on" : ""}` }, state.ai.prefs.enabled ? "AI enabled" : "AI off in Settings"),
    ),
    el("div", { class: "ai-workspace-grid" },
      block("Workspace instructions", "Syncs with Git", "sync", "Tell the assistant how to work in this workspace…", ws.instructions || "", "instructions", "instructions", 5, ro),
      block("Workspace memory", "Syncs with Git", "sync", "Facts and context the assistant should remember in this workspace…", ws.memory || "", "memory", "memory", 5, ro),
      block("Personal memory", "Only on this computer", "local", "Preferences and context about you; never synced to Git…", ws.clientMemory || "", "clientMemory", "personal memory", 4, false),
    ),
    el("div", { class: "ai-workspace-skills" },
      el("div", { class: "ai-workspace-block-head" },
        el("strong", {}, "Skills"),
        el("span", { class: "ai-sync-tag sync" }, "Syncs with Git"),
        ro ? null : el("button", { class: "small-btn", type: "button", onclick: () => {
          state.ai.workspace.skills = [...(Array.isArray(state.ai.workspace.skills) ? state.ai.workspace.skills : []), { slug: "", name: "", content: "", isNew: true }];
          render();
        } }, "+ New skill"),
      ),
      skillCards.length ? el("div", { class: "ai-skills-list" }, ...skillCards) : el("div", { class: "form-hint" }, "No skills yet. Add reusable instructions for specific workflows."),
    ),
  );
}

/**
 * Flat Library: every page and database with Source (parent) and orphan filters.
 */
export function renderLibraryView(ctx: LibraryViewContext): any {
  const { el, state, render, renderIconEl, defaultTypeIcon, openElement } = ctx;
  const lib = state.library;
  if (!state.ai.prefs.enabled && state.library.tab === "ai") state.library.tab = "pages";
  const tabs = libraryTabs(state.ai.prefs.enabled);
  if (!tabs.some((t) => t.id === lib.tab)) lib.tab = "pages";
  const tabBar = tabs.length ? el("div", { class: "library-tabs", role: "tablist", "aria-label": "Library sections" },
    ...tabs.map((t) => el("button", {
      class: `library-tab${lib.tab === t.id ? " active" : ""}`, type: "button", role: "tab",
      "aria-selected": lib.tab === t.id ? "true" : "false",
      onclick: () => { lib.tab = t.id; render(); },
    }, t.label)),
  ) : null;
  const chips = el("div", { class: "library-filters" },
    ...libraryFilters().map((f) => el("button", {
      class: `library-chip${lib.filter === f.id ? " active" : ""}`,
      onclick: () => { lib.filter = f.id; render(); },
    }, f.label)),
  );
  const queryInput = el("input", {
    class: "form-input library-search", type: "search", placeholder: "Search the Library", value: lib.query || "",
    oninput: (e: any) => { lib.query = e.target.value; renderLibraryList(); },
  });
  const rowFor = (e: Record<string, any>) => {
    const source = e.parent_id && e.parent_title
      ? el("button", { class: "library-source", onclick: (ev: any) => { ev.stopPropagation(); openElement(e.parent_kind || "page", e.parent_id); } },
          e.parent_title)
      : el("span", { class: "library-source-empty" }, "—");
    return el("tr", { class: "library-row", onclick: () => openElement(e.kind, e.id) },
      el("td", { class: "library-name-cell" },
        renderIconEl(e.icon, e.icon_image, { className: "library-icon", color: e.icon_color }) || defaultTypeIcon(e.kind, "library-icon"),
        el("span", { class: "library-row-title" }, e.title || "Untitled"),
        isElementPrivate(e) ? el("span", { class: "library-tag library-tag-private", title: "Private — hidden from AI and MCP" }, "Private") : null,
        e.unreferenced ? el("span", { class: "library-tag library-tag-unreferenced", title: "Not referenced from any page, database or sidebar root" }, "Unreferenced") : null,
        e.parentless ? el("span", { class: "library-tag", title: "No parent — a root Library element" }, "Parentless") : null,
      ),
      el("td", {}, source),
      el("td", { class: "library-date" }, formatLibraryDate(e.created_at)),
      el("td", { class: "library-date" }, formatLibraryDate(e.updated_at)),
    );
  };
  const listHost = el("div", { class: "library-list" });
  const renderLibraryList = () => {
    const rows = sortLibraryElements(filterLibraryElements(state.library.elements as any, { filter: state.library.filter, query: state.library.query }));
    if (rows.length === 0) {
      listHost.replaceChildren(el("div", { class: "placeholder library-empty" }, state.library.elements.length === 0 ? "The Library is empty — every page and database in the workspace will appear here." : "No elements match this filter."));
      return;
    }
    listHost.replaceChildren(el("table", { class: "library-table" },
      el("thead", {}, el("tr", {},
        el("th", {}, "Name"), el("th", {}, "Source"), el("th", {}, "Created"), el("th", {}, "Last edited"))),
      el("tbody", {}, ...rows.map(rowFor)),
    ));
  };
  renderLibraryList();
  const showAi = state.ai.prefs.enabled && lib.tab === "ai";
  const body = showAi
    ? renderLibraryAiWorkspace(ctx)
    : [el("div", { class: "library-toolbar" }, chips, queryInput), listHost];
  return el("main", { class: "main" },
    el("div", { class: "page-container library-page", style: "max-width:none" },
      el("h1", { class: "library-heading" }, "Library"),
      tabBar,
      ...(Array.isArray(body) ? body : [body]),
    ),
  );
}
