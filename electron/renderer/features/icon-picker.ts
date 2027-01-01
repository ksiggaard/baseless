// Page/database icon rendering and picker (emoji, Material/Tabler icon, image).
import { EMOJI_KEYWORDS } from "../emoji-data.js";
import { TABLER_ICONS } from "../tabler-icons.js";
import { canStoreFile } from "../content-settings.js";
import { base64PayloadFromDataUrl } from "../video-block.js";

export interface IconPickerContext {
  api: any;
  compressImageForStorage: any;
  contentSettings: any;
  el: any;
  getHighlightColors: () => string[];
  openMediaLibraryPicker: any;
  refresh: any;
  render: any;
  showToast: any;
  state: any;
}

export function createIconPickerFeature(ctx: IconPickerContext) {
  const { api, compressImageForStorage, contentSettings, el, getHighlightColors, openMediaLibraryPicker, refresh, render, showToast, state } = ctx;
  const EMOJI_SET = [
    "😀","😃","😄","😁","😆","😅","🤣","😂","🙂","🙃","😉","😊","😇","🥰","😍","🤩","😘","😗","😚","😙",
    "😋","😛","😜","🤪","😝","🤑","🤗","🤭","🤫","🤔","🤐","🤨","😐","😑","😶","😏","😒","🙄","😬","🤥",
    "😌","😔","😪","🤤","😴","😷","🤒","🤕","🤢","🤮","🥵","🥶","🥴","😵","🤯","🤠","🥳","😎","🤓","🧐",
    "😕","😟","🙁","😮","😯","😲","😳","🥺","😦","😧","😨","😰","😥","😢","😭","😱","😖","😣","😞","😓",
    "😩","😫","🥱","😤","😡","😠","🤬","😈","👿","💀","💩","🤡","👹","👺","👻","👽","👾","🤖","😺","😸",
    "😹","😻","😼","😽","🙀","😿","😾","🙈","🙉","🙊","💋","💌","💘","💝","💖","💗","💓","💞","💕","💟",
    "❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️","💕","💯","💢","💥","💫","💦","💨","💬","🗯️",
    "👍","👎","👌","✌️","🤞","🤟","🤘","🤙","👈","👉","👆","👇","☝️","✋","🤚","🖐️","🖖","👋","🤝","🙏",
    "💪","🦾","🦿","🦵","🦶","👂","🦻","👃","🧠","🦷","🦴","👀","👁️","👅","👄","👶","🧒","👦","👧","🧑",
    "👨","👩","🧓","👴","👵","🙍","🙎","🙅","🙆","💁","🙋","🧏","🙇","🤦","🤷","👮","🕵️","💂","🥷","👷",
    "🤴","👸","👳","👲","🧕","🤵","👰","🤰","🤱","👼","🎅","🤶","🎄","🎁","🎂","🎈","🎉","🎊","🎋","🎍",
    "🎎","🎏","🎐","🎑","🧧","🎀","🎗️","🎟️","🎫","🎖️","🏆","🏅","🥇","🥈","🥉","⚽","🏀","🏈","⚾","🥎",
    "🎾","🏐","🏉","🥏","🎱","🪀","🏓","🏸","🏒","🏑","🥍","🏏","🥅","⛳","🪁","🏹","🎣","🤿","🥊","🥋",
    "🎽","🛹","🛼","🛷","⛸️","🥌","🎿","⛷️","🏂","🏋️","🤼","🤸","🤺","🤾","🏌️","🏇","🧘","🏄","🏊","🤽",
    "🚣","🧗","🚵","🚴","🏆","🎪","🎭","🖼️","🎨","🎬","🎤","🎧","🎼","🎹","🥁","🎷","🎺","🎸","🪕","🎻",
    "🎲","♟️","🎯","🎳","🎮","🎰","🧩","🚀","🛸","🚁","🛰️","🚂","🚗","🚕","🚙","🚌","🚎","🏎️","🚓","🚑",
    "🚒","🚐","🛻","🚚","🚛","🚜","🦯","🦺","🧰","🧲","⚙️","🗜️","🔧","🔨","🛠️","⚒️","🔩","🔗","📎","📌",
    "📍","✂️","🗑️","🖊️","🖋️","✒️","📝","✏️","📚","📖","📕","📗","📘","📙","📓","📔","📒","📃","📄","📑",
    "📊","📈","📉","🗂️","📁","📂","🗃️","🗄️","📋","📅","📆","🗓️","📇","📌","📎","📏","📐","📌","🔖","🏷️",
    "💰","💴","💵","💶","💷","💸","💳","🧾","💎","⚖️","🔑","🗝️","🚪","🪑","🛋️","🛏️","🖥️","💻","⌨️","🖱️",
    "📱","📲","💾","💿","📀","🎥","📷","📸","📹","📼","🔍","🔎","🔬","🔭","📡","💡","🔦","🏮","🪔","📔",
    "⏰","⌛","⏳","📅","🔔","🔕","🔊","🔉","🔈","📢","📣","📯","🔔","🎵","🎶","✅","❌","❎","❓","❔",
    "❗","❕","⚠️","🚫","⛔","🚷","🚯","🔞","🔒","🔓","🔐","🔃","🔄","🔁","🔀","↩️","↪️","🔙","🔚","🔛",
    "🌍","🌎","🌏","🌐","🗺️","🧭","🏔️","⛰️","🌋","🗻","🏕️","🏖️","🏜️","🏝️","🏟️","🏛️","🏗️","🏘️","🏚️","🏠",
    "🏡","🏢","🏣","🏤","🏥","🏦","🏨","🏩","🏪","🏫","🏬","🏭","🏯","🏰","💒","🗼","🗽","⛪","🕌","🛕",
    "🕍","⛩️","🕋","⛲","⛺","🌁","🌃","🏙️","🌄","🌅","🌆","🌇","🌉","♨️","🎠","🛝","🎡","🎢","💈","🎪",
    "🌱","🌲","🌳","🌴","🌵","🌾","🌿","☘️","🍀","🎍","🎋","🍃","🍂","🍁","🍄","🐚","🌰","🍞","🥐","🥖",
    "🥨","🧀","🥚","🍳","🧈","🥞","🧇","🥓","🥩","🍗","🍖","🦴","🌭","🍔","🍟","🍕","🥪","🥙","🧆","🌮",
    "🌯","🥗","🥘","🍝","🍜","🍲","🍛","🍣","🍱","🥟","🦪","🍤","🍙","🍚","🍘","🍥","🥠","🥮","🍢","🍡",
    "🍧","🍨","🍦","🥧","🧁","🍰","🎂","🍮","🍭","🍬","🍫","🍿","🍩","🍪","☕","🫖","🍵","🧃","🥤","🧋",
    "🍺","🍻","🥂","🍷","🥃","🍸","🍹","🧉","🍾","⚽","⭐","🌟","✨","⚡","🔥","💧","🌊","❄️","☀️","🌤️",
    "⛅","🌧️","⛈️","🌈","☔","⛄","🌙","🌛","🌜","🌝","🌞","🪐","🌠","🌌","☄️","⭕","✖️","➕","➖","➗",
  ];

  // The full emoji list shown in the picker: the curated set plus every emoji
  // that has search keywords, deduped by base character (ignoring the VS16).
  const ALL_EMOJIS = (() => {
    const seen = new Set();
    const out = [];
    for (const e of [...EMOJI_SET, ...Object.keys(EMOJI_KEYWORDS)]) {
      const key = e.replace(/\uFE0F/g, "");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(e);
    }
    return out;
  })();

  function attachmentUrl(rel: any) {
    if (!rel) return "";
    const path = String(rel).replace(/\\/g, "/").replace(/^\/+/, "");
    return "baseless-asset://workspace/" + path.split("/").map((seg: any) => encodeURIComponent(seg)).join("/");
  }

  /** Render an element's icon (emoji or image) or an empty placeholder. */
  function renderIconEl(icon: any, iconImage: any, opts: any = {}) {
    const extra = opts.className ? " " + opts.className : "";
    if (iconImage) {
      return el("img", { class: `el-icon el-icon-img${extra}`, src: attachmentUrl(iconImage), alt: "icon" });
    }
    if (icon && typeof icon === "string" && icon.startsWith("material:")) {
      const name = icon.slice("material:".length);
      const colorClass = contentSettings().allow_icon_colors ? (getHighlightColors().includes(opts.color) ? ` ic-${opts.color}` : "") : "";
      return el("span", { class: `el-icon mi${colorClass}${extra}`, "data-material-icon": name }, name);
    }
    if (icon) return el("span", { class: `el-icon${extra}` }, icon);
    return null;
  }

  let iconPicker: any = null; // { kind, id, x, y }

  function closeIconPicker() {
    iconPicker = null;
    document.querySelector(".icon-picker")?.remove();
  }

  async function applyIcon(kind: any, id: any, payload: any) {
    const policy = contentSettings();
    let req = { ...(payload || {}) };
    if (req.image_base64) {
      if (!policy.allow_icon_images) { showToast("Image icons are disabled in this workspace"); return; }
      if (!canStoreFile(policy, "images")) { showToast("Image files are disabled in this workspace"); return; }
      const processed = await compressImageForStorage(req.filename || "icon.png", req.image_base64, req.mime || "");
      req = { ...req, image_base64: processed.base64, filename: processed.name || "icon.webp" };
    }
    if (typeof req.icon === "string" && !req.icon.startsWith("material:") && !policy.allow_emojis) {
      showToast("Emoji icons are disabled in this workspace");
      return;
    }
    if (!policy.allow_icon_colors) req.icon_color = null;
    delete req.mime;
    const r = await api.request("set_icon", kind === "workspace" ? { kind: "workspace", id: "", ...req } : { kind, id, ...req });
    if (!r.ok) { state.queryError = r.error; console.error(r.error); return; }
    if (payload.icon) rememberIcon(payload.icon);
    closeIconPicker();
    if (kind === "workspace") {
      state.meta.icon = r.result.icon || null;
      state.meta.iconImage = r.result.icon_image || null;
      state.meta.iconColor = r.result.icon_color || null;
      render();
      return;
    }
    await refresh();
    if (state.selection.kind === "page" && state.selection.id === id) {
      if (state.selection.data) {
        state.selection.data.properties = { ...(state.selection.data.properties || {}), icon: r.result.icon, icon_image: r.result.icon_image };
        if (r.result.icon_color) state.selection.data.properties.icon_color = r.result.icon_color;
        else delete state.selection.data.properties.icon_color;
        // Drop nulls so properties panel doesn't show empty icon keys.
        if (!state.selection.data.properties.icon) delete state.selection.data.properties.icon;
        if (!state.selection.data.properties.icon_image) delete state.selection.data.properties.icon_image;
      }
    } else if (state.selection.kind === "database" && state.selection.id === id) {
      if (state.selection.data) { state.selection.data.icon = r.result.icon; state.selection.data.icon_image = r.result.icon_image; state.selection.data.icon_color = r.result.icon_color; }
    }
    render();
  }

  function fileToBase64(file: any) {
    return new Promise((resolve: any, reject: any) => {
      const fr = new FileReader();
      fr.onload = () => {
        resolve(base64PayloadFromDataUrl(fr.result));
      };
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(file);
    });
  }

  async function uploadIconFile(kind: any, id: any, file: any) {
    if (!file) return;
    const b64 = await fileToBase64(file);
    await applyIcon(kind, id, { image_base64: b64, filename: file.name || "icon.png", mime: file.type || "" });
  }

  const RECENT_ICONS_KEY = "baseless.recentIcons";
  const RECENT_ICONS_MAX = 12;

  function loadRecentIcons() {
    try {
      const v = JSON.parse(localStorage.getItem(RECENT_ICONS_KEY) || "[]");
      return Array.isArray(v) ? v.filter((x: any) => typeof x === "string") : [];
    } catch { return []; }
  }

  function rememberIcon(value: any) {
    if (!value || typeof value !== "string") return;
    if (value.startsWith("material:")) { /* icons tab handled as material:<name> */ }
    const list = loadRecentIcons().filter((x: any) => x !== value);
    list.unshift(value);
    try { localStorage.setItem(RECENT_ICONS_KEY, JSON.stringify(list.slice(0, RECENT_ICONS_MAX))); } catch { /* ignore */ }
  }

  /** Render the recent-icons strip (emoji or material) used as a quick-access row. */
  function recentIconsRow(tab: any, pending: any, pick: any) {
    const recent = loadRecentIcons();
    const items = recent.filter((v: any) => (tab === "material" ? v.startsWith("material:") : !v.startsWith("material:")));
    if (!items.length) return null;
    return el("div", { class: "icon-recent" },
      el("div", { class: "icon-recent-label" }, "Recently used"),
      el("div", { class: "icon-recent-grid" },
        ...items.map((v: any) => {
          if (v.startsWith("material:")) {
            return el("button", {
              class: `icon-cell mi${pending === v ? " selected" : ""}`,
              title: v.slice("material:".length).replace(/[-_]/g, " "),
              onmousedown: (ev: any) => { ev.preventDefault(); pick(v); },
            }, v.slice("material:".length));
          }
          return el("button", {
            class: `icon-cell${pending === v ? " selected" : ""}`,
            title: (EMOJI_KEYWORDS[v] || []).slice(0, 4).join(", "),
            onmousedown: (ev: any) => { ev.preventDefault(); pick(v); },
          }, v);
        }),
      ),
    );
  }

  function renderIconPicker() {
    document.querySelector(".icon-picker")?.remove();
    if (!iconPicker) return;
    const { kind, id, x, y } = iconPicker;
    const bulkPick = typeof iconPicker.onPick === "function";
    // Emoji-only consumer (e.g. quiz player join): no tabs, no image/colour, and
    // the callback receives the bare emoji. `openEmojiPicker` sets this mode.
    const emojiOnly = iconPicker.mode === "emoji";
    const allowEmojis = contentSettings().allow_emojis;
    const allowIconImages = !emojiOnly && contentSettings().allow_icon_images && iconPicker.allowImage !== false;
    const allowIconColors = contentSettings().allow_icon_colors;
    const commitIcon = async (payload: any) => {
      if (bulkPick) {
        const cb = iconPicker?.onPick;
        const next = { ...(payload || {}) };
        if (!allowIconColors) next.icon_color = null;
        closeIconPicker();
        if (typeof cb === "function") cb(next);
        return;
      }
      await applyIcon(kind, id, payload);
    };
    let tab = emojiOnly ? "emoji" : iconPicker.tab || (allowEmojis ? "emoji" : "material");
    if (tab === "emoji" && !allowEmojis && !emojiOnly) tab = "material";
    if (tab === "image" && !allowIconImages) tab = "material";
    iconPicker.tab = tab;

    const pop = el("div", { class: "icon-picker", style: `left:${x}px; top:${y}px` });

    const tabBtn = (key: any, label: any) =>
      el("button", { class: `icon-tab${tab === key ? " active" : ""}`, onmousedown: (e: any) => { e.preventDefault(); iconPicker.tab = key; iconPicker.pending = null; renderIconPicker(); } }, label);
    const tabs = emojiOnly ? null : el("div", { class: "icon-tabs" },
      ...(allowEmojis ? [tabBtn("emoji", "Emoji")] : []),
      tabBtn("material", "Icons"),
      ...(allowIconImages ? [tabBtn("image", "Image")] : []),
    );

    // Search filter (emoji / icons tabs only).
    const search = el("input", {
      class: "icon-search", type: "text",
      placeholder: tab === "emoji" ? "Search emoji… (e.g. rocket, smile)" : "Search icons… (e.g. home, rocket)",
      value: iconPicker.query || "",
    });
    const grid = el("div", { class: "icon-grid" });

    const pick = (value: any) => {
      if (emojiOnly) {
        const cb = iconPicker?.onPick;
        closeIconPicker();
        if (typeof cb === "function") cb(String(value));
        return;
      }
      // Emoji are always full-colour: apply straight away, no colour step.
      // Monochrome icons still ask for a colour, unless the workspace
      // disallows coloured icons (then they use the theme default).
      if (!String(value).startsWith("material:") || !allowIconColors) {
        commitIcon({ icon: value, icon_color: null });
        return;
      }
      iconPicker.pending = value;
      renderIconPicker();
    };

    const fill = (q: any) => {
      iconPicker.query = q;
      const query = q.toLowerCase();
      if (tab === "emoji") {
        let list;
        if (!query) list = ALL_EMOJIS;
        else {
          const scored = [];
          for (const e of ALL_EMOJIS) {
            const kws = EMOJI_KEYWORDS[e] || [];
            let score = -1;
            if (e === q) score = 100;
            for (const kw of kws) {
              const k = kw.toLowerCase();
              if (k === query) score = Math.max(score, 90);
              else if (k.startsWith(query)) score = Math.max(score, 70);
              else if (k.includes(query)) score = Math.max(score, 50);
            }
            if (score < 0 && e.includes(q)) score = 40;
            if (score >= 0) scored.push([score, e]);
          }
          scored.sort((a: any, b: any) => b[0] - a[0]);
          list = scored.map(([, e]: any) => e);
        }
        const recentRow = !query ? recentIconsRow("emoji", iconPicker.pending, pick) : null;
        grid.replaceChildren(
          ...[
            recentRow,
            ...list.map((e: any) => el("button", {
              class: `icon-cell${iconPicker.pending === e ? " selected" : ""}`,
              title: (EMOJI_KEYWORDS[e] || []).slice(0, 4).join(", "),
              onmousedown: (ev: any) => { ev.preventDefault(); pick(e); },
            }, e)),
            list.length === 0 ? el("div", { class: "icon-empty" }, "No emoji found") : null,
          ].filter(Boolean),
        );
      } else {
        const titleCase = (n: any) => n.replace(/[-_]/g, " ");
        let list;
        if (!query) list = TABLER_ICONS;
        else {
          const scored = [];
          for (const n of TABLER_ICONS) {
            const readable = titleCase(n);
            let score = -1;
            if (n === query || readable === query) score = 100;
            else if (n.startsWith(query) || readable.startsWith(query)) score = 70;
            else if (n.includes(query) || readable.includes(query)) score = 50;
            if (score >= 0) scored.push([score, n]);
          }
          scored.sort((a: any, b: any) => b[0] - a[0] || a[1].localeCompare(b[1]));
          list = scored.map(([, n]: any) => n);
        }
        const recentRow = !query ? recentIconsRow("material", iconPicker.pending, pick) : null;
        grid.replaceChildren(
          ...[
            recentRow,
            ...list.map((n: any) => el("button", {
              class: `icon-cell mi${iconPicker.pending === `material:${n}` ? " selected" : ""}`,
              title: titleCase(n),
              onmousedown: (ev: any) => { ev.preventDefault(); pick(`material:${n}`); },
            }, n)),
            list.length === 0 ? el("div", { class: "material-empty" }, "No icons found") : null,
          ].filter(Boolean),
        );
      }
    };
    search.addEventListener("input", () => fill(search.value.trim()));

    // Colour row: shown once an icon is pending (every selection asks for a colour).
    const colorRow = () => {
      if (!allowIconColors) return null;
      if (!iconPicker.pending) return null;
      const pendingEl = renderIconEl(iconPicker.pending, null, { className: "pending-icon", color: iconPicker.color });
      const swatches = [
        el("button", { class: "icon-color-swatch ic-default", title: "Default", onmousedown: (e: any) => { e.preventDefault(); commitIcon({ icon: iconPicker.pending, icon_color: null }); } }),
        ...getHighlightColors().map((c: any) => el("button", {
          class: `icon-color-swatch ic-${c}`,
          title: c,
          onmousedown: (e: any) => { e.preventDefault(); commitIcon({ icon: iconPicker.pending, icon_color: c }); },
        }, " ")),
      ];
      // Fill the colour swatches with the palette colours.
      for (const sw of swatches.slice(1)) {
        const c = sw.title;
        sw.style.background = `var(--hl-${c})`;
      }
      return el("div", { class: "icon-color-row" },
        el("span", { class: "icon-color-label" }, "Pick a color for this icon"),
        pendingEl, ...swatches,
      );
    };

    // Upload button
    const fileInput = el("input", { type: "file", accept: "image/*", style: "display:none" });
    fileInput.addEventListener("change", () => { const f = fileInput.files?.[0]; if (f) uploadIconFile(kind, id, f); });

    // Drop zone
    const drop = el("div", { class: "icon-drop" }, "Drop an image here, or ", el("button", { class: "small-btn", onmousedown: (ev: any) => { ev.preventDefault(); fileInput.click(); } }, "choose a file"));
    drop.addEventListener("dragover", (ev: any) => { ev.preventDefault(); drop.classList.add("dragging"); });
    drop.addEventListener("dragleave", () => drop.classList.remove("dragging"));
    drop.addEventListener("drop", async (ev: any) => {
      ev.preventDefault();
      drop.classList.remove("dragging");
      const f = ev.dataTransfer?.files?.[0];
      if (f) await uploadIconFile(kind, id, f);
    });

    // Image tab: the file upload lives in its own tab (with a preview of the current image icon).
    const currentEl = state.elements.find((e: any) => e.kind === kind && e.id === id);
    const mediaIconBtn = el("button", { class: "small-btn icon-media-btn", type: "button", onmousedown: (ev: any) => { ev.preventDefault(); ev.stopPropagation(); closeIconPicker(); openMediaLibraryPicker({ kind: "image", title: "Choose icon image", onPick: async (path: any) => { await applyIcon(kind, id, { image_path: path }); } }); } }, "Choose from Media library…");
    const imageTab = el("div", { class: "icon-image-tab" },
      currentEl?.icon_image
        ? el("div", { class: "icon-image-preview" }, el("img", { src: attachmentUrl(currentEl.icon_image), alt: "" }), el("span", { class: "rootline" }, "Current image icon"))
        : null,
      drop,
      mediaIconBtn,
    );
    const imageHint = el("div", { class: "icon-image-hint" }, "Upload an image to use as the icon (stored as a content-addressed attachment).");

    const removeBtn = el("button", { class: "small-btn icon-remove", title: "Clear this icon", onmousedown: (ev: any) => { ev.preventDefault(); commitIcon({ icon: null }); } }, "Clear icon");

    if (emojiOnly) {
      pop.append(
        el("div", { class: "icon-head" }, iconPicker.title || "Choose an emoji"),
        search,
        grid,
      );
      document.body.append(pop);
      fill(iconPicker.query || "");
    } else {
      pop.append(
        el("div", { class: "icon-head" }, "Icon"),
        tabs,
        tab === "image" ? imageTab : colorRow() || "",
        ...(tab === "image" ? [imageHint] : [search, grid]),
        el("div", { class: "icon-foot" }, fileInput, removeBtn),
      );
      document.body.append(pop);
      if (tab !== "image") fill(iconPicker.query || "");
    }
    // Keep the popover inside the viewport.
    requestAnimationFrame(() => {
      const r = pop.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
      if (r.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
    });
  }

  function openIconPicker(kind: any, id: any, anchor: any) {
    const r = anchor.getBoundingClientRect();
    const element = kind === "workspace"
      ? { icon: state.meta.icon, icon_image: state.meta.iconImage, icon_color: state.meta.iconColor }
      : state.elements.find((e: any) => e.kind === kind && e.id === id);
    const curIcon = element?.icon || "";
    const tab = element?.icon_image ? "image" : curIcon.startsWith("material:") ? "material" : "emoji";
    const color = element?.icon_color || null;
    iconPicker = { kind, id, x: Math.round(r.left), y: Math.round(r.bottom + 6), tab, query: "", color, pending: null };
    renderIconPicker();
  }

  /** Open the shared icon picker in bulk mode; choosing an emoji/icon/colour
   *  (or Clear icon) calls `onPick` with a set_icon payload instead of writing
   *  to a single page. */
  function openBulkIconPicker(anchor: any, onPick: any) {
    const r = anchor.getBoundingClientRect();
    iconPicker = {
      kind: "bulk", id: "", x: Math.round(r.left), y: Math.round(r.bottom + 6),
      tab: "emoji", query: "", color: null, pending: null, onPick, allowImage: false,
    };
    renderIconPicker();
  }

  /** Emoji-only picker using the same ALL_EMOJIS grid and keyword search as the
   *  page-icon picker. `anchor` is an element (or a function returning a rect);
   *  `onPick(emoji)` gets the bare emoji. Used by the quiz join flow so hosts
   *  and players pick from the same emoji set. */
  function openEmojiPicker(anchor: any, onPick: (emoji: string) => void, opts: any = {}) {
    const r = typeof anchor === "function" ? anchor() : anchor.getBoundingClientRect();
    const width = 340;
    const height = 340;
    const placeAbove = opts.placement === "above" || (opts.placement === "auto" && r.bottom + 6 + height > window.innerHeight - 8);
    const x = Math.max(8, Math.min(window.innerWidth - width - 8, Math.round(r.left + r.width / 2 - width / 2)));
    const y = placeAbove ? Math.max(8, Math.round(r.top - 6 - height)) : Math.round(r.bottom + 6);
    iconPicker = {
      kind: "emoji", id: "", mode: "emoji", title: opts.title || "Choose an emoji",
      x, y, tab: "emoji", query: "", color: null, pending: null, onPick, allowImage: false,
    };
    renderIconPicker();
  }

  // ---- Cross-block text selection (mouse drag across block editables) ----
  // Each block is its own contenteditable, so the browser's native drag stops at
  // the block boundary. We place the caret ourselves from the pointer and drive
  // the selection with setBaseAndExtent, which can span separate editables.
  return {
    attachmentUrl, renderIconEl, closeIconPicker, applyIcon, fileToBase64, uploadIconFile,
    loadRecentIcons, rememberIcon, recentIconsRow, renderIconPicker, openIconPicker,
    openBulkIconPicker, openEmojiPicker, getIconPicker: () => iconPicker,
  };
}
