// Media library view, actions and picker. Pure media-model imports; DOM,
// state and app-shell callbacks are injected through a factory context.
import {
  MEDIA_KIND_FILTERS, MEDIA_VIEW_MODES, normalizeMediaViewMode, mediaContextLabel,
  mediaKindLabel, mediaDisplayName, filterMediaItems, summarizeMedia,
} from "../media-model.js";
import type { ElBuilder } from "./types.js";
import type { MediaItem, MediaReference } from "../media-model.js";

interface MediaApi {
  request(cmd: string, args?: Record<string, unknown>): Promise<any>;
  pickImage?(): Promise<any>;
  pickVideo?(): Promise<any>;
  pickAudio?(): Promise<any>;
  pickFile?(kind: string): Promise<any>;
  mediaSetGitExcluded?(excluded: boolean): Promise<any>;
  storageDownload?(path: string): Promise<any>;
  storageRemoveLocal?(path: string): Promise<any>;
  storageDeleteRemote?(path: string): Promise<any>;
}

interface MediaState {
  media: {
    items: MediaItem[];
    summary?: Record<string, any> | null;
    view: string;
    query: string;
    kind: string;
    filter: string;
    selectedPath: string;
    gitIgnored?: boolean;
    loading?: boolean;
    error?: string;
  };
  meta: { media?: { exclude_from_git?: boolean } };
  [key: string]: unknown;
}

export interface MediaContext {
  el: ElBuilder;
  state: MediaState;
  api: MediaApi;
  showToast: (message: string) => void;
  render: () => void;
  currentReadonly: () => boolean;
  openWorkspaceView: () => void;
  openElement: (kind: string, id: string, opts?: Record<string, unknown>) => Promise<unknown>;
  loadMediaLibrary: (opts?: { silent?: boolean }) => Promise<unknown>;
  adoptMeta: (info: any) => void;
  attachmentUrl: (rel: string) => string;
  compressImageForStorage: (name: string, base64: string, mime?: string) => Promise<{ name?: string; base64?: string } | null | undefined>;
}

type MediaPicker = { overlay: any; onKey: (e: any) => void };

export function createMediaFeature(ctx: MediaContext) {
  const {
    el, state, api, showToast, render, currentReadonly, openWorkspaceView, openElement,
    loadMediaLibrary, adoptMeta, attachmentUrl, compressImageForStorage,
  } = ctx;
  function formatMediaBytes(n: unknown) {
    let v = Number(n) || 0;
    if (v < 1024) return `${v} B`;
    const units = ["KB", "MB", "GB", "TB"];
    let i = -1;
    do { v /= 1024; i++; } while (v >= 1024 && i < units.length - 1);
    return `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10} ${units[i]}`;
  }
  
  function mediaThumbNode(item: MediaItem | null | undefined, cls = "") {
    const extra = cls ? ` ${cls}` : "";
    if (item && item.kind === "image") {
      return el("img", { class: `media-thumb${extra}`, src: attachmentUrl(item.path), alt: "", loading: "lazy", draggable: "false" });
    }
    if (item && item.kind === "video" && item.local) {
      return el("video", { class: `media-thumb media-thumb-video${extra}`, src: attachmentUrl(item.path), preload: "metadata", muted: "muted", playsinline: "inline", tabindex: "-1" });
    }
    const icon = item && item.kind === "video" ? "video" : item && item.kind === "audio" ? "music" : item && item.kind === "image" ? "image" : "attach_file";
    return el("span", { class: `media-thumb media-thumb-icon${extra}`, "aria-hidden": "true" }, el("span", { class: "mi" }, icon));
  }
  
  function openMediaReference(ref: MediaReference | null | undefined) {
    if (!ref) return;
    if (ref.kind === "workspace") { openWorkspaceView(); return; }
    if (ref.kind === "database" && ref.id) { openElement("database", ref.id); return; }
    if (ref.kind === "page" && ref.id) { openElement("page", ref.id); }
  }
  
  function renderMediaReferences(item: MediaItem) {
    const refs = Array.isArray(item.references) ? item.references : [];
    if (!refs.length) return el("span", { class: "media-badge media-badge-orphan", title: "Not referenced anywhere in the workspace" }, "Orphan");
    return el("div", { class: "media-refs" }, ...refs.map((r: MediaReference) => {
      const title = r.title || r.id || "Workspace";
      const label = `${title} · ${mediaContextLabel(r.context || "")}${Number(r.count) > 1 ? ` ×${r.count}` : ""}`;
      return el("button", {
        class: "media-ref-chip", type: "button",
        title: r.kind === "workspace" ? "Open workspace settings" : `Open ${title}`,
        onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); openMediaReference(r); },
      }, label);
    }));
  }
  
  async function pickMediaUpload(kind = "all") {
    let pick = null;
    try {
      if (kind === "image") pick = await api.pickImage?.();
      else if (kind === "video") pick = await api.pickVideo?.();
      else if (kind === "audio") pick = await api.pickAudio?.();
      else pick = await (api.pickFile ? api.pickFile("") : api.pickImage?.());
    } catch (e: any) { showToast(`Couldn't open file: ${String((e && e.message) || e)}`); return null; }
    if (!pick) return null;
    if (pick.error) { showToast(`Couldn't open file: ${pick.error}`); return null; }
    if (!pick.base64) return null;
    let payload = { name: pick.name || "file", base64: pick.base64 };
    if (kind === "image" || /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(payload.name)) {
      try {
        const processed = await compressImageForStorage(payload.name || "image.png", payload.base64, pick.mime || "");
        if (processed && processed.base64) payload = { name: processed.name || payload.name, base64: processed.base64 };
      } catch { /* store original bytes if compression is unavailable */ }
    }
    const r = await api.request("store_asset", { filename: payload.name, data_base64: payload.base64 });
    if (!r || !r.ok) { showToast(`Couldn't store media: ${(r && r.error) || "unknown error"}`); return null; }
    showToast(`Added “${payload.name}” to Media`);
    return r.result.path;
  }
  
  async function deleteMediaItem(item: MediaItem | null | undefined, { confirmFirst = true, refresh = true }: { confirmFirst?: boolean; refresh?: boolean } = {}) {
    if (!item) return false;
    if (!item.orphan) { showToast("This media file is still referenced — remove those references first"); return false; }
    if (confirmFirst && !window.confirm(`Delete orphaned media “${mediaDisplayName(item)}”?`)) return false;
    try {
      let r = null;
      if (item.local) {
        r = await api.request("delete_media", { path: item.path });
        if (!r || !r.ok) { showToast((r && r.error) || "Could not delete media"); return false; }
      }
      if (item.remote) {
        r = await api.storageDeleteRemote?.(item.path);
        if (r && r.ok === false) { showToast(r.error || "Could not delete remote media"); return false; }
      }
      if (refresh) { showToast(`Deleted “${mediaDisplayName(item)}”`); await loadMediaLibrary({ silent: true }); }
      return true;
    } catch (e: any) { showToast(`Could not delete media: ${String((e && e.message) || e)}`); return false; }
  }
  
  async function deleteOrphanMedia() {
    const orphans = state.media.items.filter((i: MediaItem) => i.orphan);
    if (!orphans.length) return;
    if (!window.confirm(`Delete ${orphans.length} orphaned media file${orphans.length === 1 ? "" : "s"}?`)) return;
    let done = 0;
    let failed = 0;
    for (const item of orphans) {
      if (await deleteMediaItem(item, { confirmFirst: false, refresh: false })) done++;
      else failed++;
    }
    showToast(failed ? `Deleted ${done} orphaned file${done === 1 ? "" : "s"}; ${failed} failed` : `Deleted ${done} orphaned media file${done === 1 ? "" : "s"}`);
    await loadMediaLibrary({ silent: true });
  }
  
  async function toggleMediaGitExcluded(excluded: boolean) {
    if (!api.mediaSetGitExcluded) { showToast("Git media settings are unavailable"); render(); return; }
    const r = await api.mediaSetGitExcluded(!!excluded);
    if (!r || !r.ok) { showToast((r && r.error) || "Could not update Git media setting"); render(); return; }
    if (r.info) adoptMeta(r.info);
    state.media.gitIgnored = !!excluded;
    showToast(excluded ? "Media is now kept out of Git" : "Media is included in Git again");
    await loadMediaLibrary({ silent: true });
  }
  
  function setMediaView(view: unknown): void {
    state.media.view = normalizeMediaViewMode(view);
    try { localStorage.setItem("baseless.mediaView", state.media.view); } catch { /* ignore */ }
    render();
  }
  
  async function mediaStorageAction(action: string, item: MediaItem, message: string): Promise<void> {
    if (action === "delete_remote" && !window.confirm(`Remove “${mediaDisplayName(item)}” from S3?`)) return;
    const fn = action === "download" ? api.storageDownload : action === "remove_local" ? api.storageRemoveLocal : api.storageDeleteRemote;
    if (!fn) return;
    const r = await fn(item.path);
    if (!r || r.ok === false) { showToast((r && r.error) || "Storage action failed"); return; }
    showToast(message);
    await loadMediaLibrary({ silent: true });
  }
  
  function renderMediaView() {
    const media = state.media;
    const summary = media.summary || summarizeMedia(media.items);
    const ro = currentReadonly();
    const cardView = media.view !== "list";
    const selectMedia = (e: any, path: string) => {
      if (e.target.closest?.("button, a, input, label")) return;
      state.media.selectedPath = state.media.selectedPath === path ? "" : path;
      render();
    };
    const listHost = el("div", { class: `media-list ${cardView ? "media-list-cards" : "media-list-rows"}` });
    const renderMediaList = () => {
      const rows = filterMediaItems(media.items, { query: media.query, kind: media.kind, filter: media.filter });
      if (media.loading) { listHost.replaceChildren(el("div", { class: "placeholder media-empty" }, "Loading media…")); return; }
      if (media.error) { listHost.replaceChildren(el("div", { class: "placeholder media-empty" }, media.error)); return; }
      if (!rows.length) {
        listHost.replaceChildren(el("div", { class: "placeholder media-empty" }, media.items.length ? "No media matches this filter." : "The media library is empty. Add images, videos, audio or files to store them in the central assets folder."));
        return;
      }
      const isCard = media.view !== "list";
      listHost.replaceChildren(el("div", { class: isCard ? "media-cards" : "media-rows" }, ...rows.map((item: MediaItem) => {
        const actions = el("div", { class: isCard ? "media-card-actions" : "media-actions" });
        if (!ro && item.orphan) {
          actions.append(el("button", { class: "small-btn danger-btn", type: "button", title: "Delete orphaned media", onclick: () => deleteMediaItem(item) }, "Delete"));
        }
        if (item.remote && !item.local) {
          actions.append(el("button", { class: "small-btn", type: "button", title: "Download from S3", onclick: () => mediaStorageAction("download", item, `Downloaded “${mediaDisplayName(item)}”`) }, "Download"));
        }
        if (item.remote && item.local && !ro) {
          actions.append(el("button", { class: "small-btn", type: "button", title: "Remove the local copy (S3 keeps it)", onclick: () => mediaStorageAction("remove_local", item, `Removed local copy of “${mediaDisplayName(item)}”`) }, "Remove local"));
        }
        if (item.remote && !ro) {
          actions.append(el("button", { class: "small-btn", type: "button", title: "Remove from S3", onclick: () => mediaStorageAction("delete_remote", item, `Removed “${mediaDisplayName(item)}” from S3`) }, "Remove S3"));
        }
        const nameRow = el("div", { class: "media-name-row" },
          el("span", { class: "media-name", title: item.path }, mediaDisplayName(item)),
          el("span", { class: "media-badge" }, mediaKindLabel(item.kind || "file")),
          item.remote ? el("span", { class: "media-badge media-badge-s3", title: item.local ? "Stored locally and in S3" : "Stored only in S3 — downloads on demand" }, item.local ? "S3 copy" : "S3 only") : null,
          item.orphan ? el("span", { class: "media-badge media-badge-orphan" }, "Orphan") : null,
        );
        const meta = el("div", { class: "media-meta" }, `${formatMediaBytes(item.size)} · ${item.path}`);
        const refsLabel = el("div", { class: "media-refs-label" }, item.orphan ? "Not referenced anywhere in this workspace" : `Referenced ${item.reference_count || 0} time${item.reference_count === 1 ? "" : "s"}:`);
        const refs = item.orphan ? null : renderMediaReferences(item);
        const selected = state.media.selectedPath === item.path;
        const pickAttrs = {
          class: "",
          onclick: (e: any) => selectMedia(e, item.path),
          onkeydown: (e: any) => {
            if ((e.key === "Enter" || e.key === " ") && !e.target.closest?.("button, a, input, label")) {
              e.preventDefault();
              selectMedia({ target: e.target }, item.path);
            }
          },
          tabindex: "0",
        };
        if (isCard) {
          return el("article", {
            ...pickAttrs,
            class: `media-card${item.orphan ? " is-orphan" : ""}${selected ? " selected" : ""}`,
            "aria-selected": selected ? "true" : "false",
          },
            el("div", { class: "media-card-thumb" }, mediaThumbNode(item)),
            el("div", { class: "media-card-body" },
              el("div", { class: "media-card-main" }, nameRow, meta, refsLabel, refs),
              actions.childNodes.length ? actions : null,
            ),
          );
        }
        return el("div", {
          ...pickAttrs,
          class: `media-row${item.orphan ? " is-orphan" : ""}${selected ? " selected" : ""}`,
          "aria-selected": selected ? "true" : "false",
        },
          el("div", { class: "media-row-thumb" }, mediaThumbNode(item)),
          el("div", { class: "media-row-main" }, nameRow, meta, refsLabel, refs),
          actions,
        );
      })));
    };
    renderMediaList();
    const queryInput = el("input", {
      class: "form-input library-search media-search", type: "search", placeholder: "Search media and references", value: media.query || "",
      oninput: (e: any) => { media.query = e.target.value; renderMediaList(); },
    });
    const kindChips = el("div", { class: "library-filters media-kind-filters" }, ...MEDIA_KIND_FILTERS.map((k) =>
      el("button", { class: `library-chip${media.kind === k.id ? " active" : ""}`, type: "button", onclick: () => { media.kind = k.id; render(); } }, k.label),
    ));
    const filterChips = el("div", { class: "library-filters media-filter-chips" },
      el("button", { class: `library-chip${media.filter === "all" ? " active" : ""}`, type: "button", onclick: () => { media.filter = "all"; render(); } }, "All media"),
      el("button", { class: `library-chip${media.filter === "orphans" ? " active" : ""}`, type: "button", onclick: () => { media.filter = "orphans"; render(); } }, `Orphans (${summary.orphan_count || 0})`),
    );
    const gitChk = el("input", { type: "checkbox", checked: media.gitIgnored || state.meta.media?.exclude_from_git ? "checked" : null, disabled: ro ? "disabled" : null });
    gitChk.checked = !!(media.gitIgnored || state.meta.media?.exclude_from_git);
    gitChk.addEventListener("change", () => void toggleMediaGitExcluded(gitChk.checked));
    return el("main", { class: "main" },
      el("div", { class: "page-container library-page media-page", style: "max-width:none" },
        el("div", { class: "media-head" },
          el("div", {},
            el("h1", { class: "library-heading" }, "Media"),
            el("p", { class: "form-hint media-subtitle" }, `${summary.total_count || 0} file${summary.total_count === 1 ? "" : "s"} · ${formatMediaBytes(summary.total_bytes)} · ${summary.orphan_count || 0} orphan${summary.orphan_count === 1 ? "" : "s"} (${formatMediaBytes(summary.orphan_bytes)})`),
          ),
          el("div", { class: "media-head-actions" },
            el("button", { class: "small-btn primary", type: "button", disabled: ro ? "disabled" : null, title: ro ? "Workspace is read-only" : "Add an image, video, audio or file to the media library", onclick: async () => { if (ro) return; const path = await pickMediaUpload("all"); if (path) await loadMediaLibrary({ silent: true }); } }, "＋ Add media…"),
            el("button", { class: "small-btn", type: "button", title: "Rescan media and references", onclick: () => void loadMediaLibrary({ silent: true }) }, "Refresh"),
            summary.orphan_count ? el("button", { class: "small-btn danger-btn", type: "button", disabled: ro ? "disabled" : null, title: "Delete all orphaned media files", onclick: () => void deleteOrphanMedia() }, `Delete orphans (${summary.orphan_count})`) : null,
          ),
        ),
        el("div", { class: "media-git-row" },
          el("label", { class: "settings-check media-git-check" }, gitChk, el("span", {}, "Keep media out of Git")),
          el("span", { class: "form-hint" }, "New uploads go to assets/ and this adds assets/ + attachments/ to .gitignore, untracking already-tracked media while keeping local files. Existing Git history is not rewritten."),
        ),
        el("div", { class: "library-toolbar media-toolbar" }, kindChips, filterChips, queryInput,
          el("div", { class: "media-view-toggle", role: "group", "aria-label": "Media layout" }, ...MEDIA_VIEW_MODES.map((v) =>
            el("button", {
              class: `small-btn media-view-btn${media.view === v.id ? " active" : ""}`, type: "button",
              title: `${v.label} view`, "aria-pressed": media.view === v.id ? "true" : "false",
              onclick: () => setMediaView(v.id),
            }, el("span", { class: "mi", "aria-hidden": "true" }, v.id === "cards" ? "layout-grid" : "list"), v.label),
          )),
        ),
        listHost,
      ),
    );
  }
  
  /** Modal media picker used by image/video/audio/cover/icon/background choosers. */
  let mediaPicker: MediaPicker | null = null;
  function closeMediaLibraryPicker(): void {
    if (!mediaPicker) return;
    document.removeEventListener("keydown", mediaPicker.onKey, true);
    mediaPicker.overlay.remove();
    mediaPicker = null;
  }
  function openMediaLibraryPicker({ kind = "all", title = "Media library", onPick }: { kind?: string; title?: string; onPick?: (path: string, item: MediaItem) => void } = {}): void {
    closeMediaLibraryPicker();
    const overlay = el("div", { class: "confirm-overlay media-picker-overlay" });
    const list = el("div", { class: "media-picker-list" }, el("div", { class: "placeholder" }, "Loading media…"));
    const search = el("input", { class: "form-input media-picker-search", type: "search", placeholder: "Search media…", autocomplete: "off" });
    let items: MediaItem[] = [];
    const pick = (item: MediaItem) => { closeMediaLibraryPicker(); onPick?.(item.path, item); };
    const renderList = () => {
      const rows = filterMediaItems(items, { query: search.value, kind, filter: "all" });
      if (!rows.length) {
        list.replaceChildren(el("div", { class: "placeholder media-picker-empty" }, search.value.trim() ? "No media matches this search." : `No ${kind === "all" ? "media" : mediaKindLabel(kind).toLowerCase() + " files"} in this workspace yet. Upload one to add it to the library.`));
        return;
      }
      list.replaceChildren(el("div", { class: "media-picker-grid" }, ...rows.map((item: MediaItem) =>
        el("button", { class: "media-pick-item", type: "button", title: item.path, onclick: () => pick(item) },
          el("span", { class: "media-pick-thumb-wrap" }, mediaThumbNode(item, "media-pick-thumb")),
          el("span", { class: "media-pick-main" },
            el("span", { class: "media-pick-name" }, mediaDisplayName(item)),
            el("span", { class: "media-pick-meta" }, `${mediaKindLabel(item.kind || "file")} · ${formatMediaBytes(item.size)}${item.remote ? (item.local ? " · S3" : " · S3 only") : ""}`),
          ),
          item.orphan ? el("span", { class: "media-badge media-badge-orphan" }, "Orphan") : null,
        ),
      )));
    };
    const upload = el("button", { class: "small-btn primary", type: "button", onclick: async () => {
      const path = await pickMediaUpload(kind);
      if (!path) return;
      let fresh = null;
      try { fresh = await api.request("media_library"); } catch { fresh = null; }
      if (!mediaPicker || mediaPicker.overlay !== overlay) return;
      if (fresh && fresh.ok && fresh.result) items = fresh.result.items || [];
      const item = items.find((i: MediaItem) => i.path === path) || { path, name: path.split("/").pop(), kind: kind === "all" ? "file" : kind, size: 0, references: [], orphan: true };
      pick(item);
    } }, "Upload new…");
    const closeBtn = el("button", { class: "small-btn", type: "button", onclick: () => closeMediaLibraryPicker() }, "Close");
    const dialog = el("div", { class: "confirm-dialog media-picker-dialog", role: "dialog", "aria-modal": "true", "aria-label": title },
      el("div", { class: "media-picker-head" }, el("div", { class: "confirm-title" }, title), closeBtn),
      el("div", { class: "media-picker-toolbar" }, search, upload),
      list,
    );
    overlay.append(dialog);
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMediaLibraryPicker(); } };
    mediaPicker = { overlay, onKey };
    document.addEventListener("keydown", onKey, true);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) closeMediaLibraryPicker(); });
    search.addEventListener("input", renderList);
    document.body.append(overlay);
    (async () => {
      let r = null;
      try { r = await api.request("media_library"); } catch { r = null; }
      if (!mediaPicker || mediaPicker.overlay !== overlay) return;
      items = r && r.ok && r.result ? (r.result.items || []) : [];
      renderList();
      search.focus();
    })();
  }
  return {
    renderMediaView, openMediaLibraryPicker, closeMediaLibraryPicker,
    pickMediaUpload, deleteMediaItem, deleteOrphanMedia, toggleMediaGitExcluded,
    setMediaView, mediaStorageAction,
  };
}
