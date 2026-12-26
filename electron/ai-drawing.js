// Pure builder for AI-created inline drawings: turns a compact diagram spec
// (typed/shaped nodes grouped into layers plus bound connections) into a
// Baseless drawing scene using the same model/serialization as the editor.
import {
  emptyDrawing,
  addShape,
  addText,
  addArrow,
  setDrawingFullWidth,
  setDrawingGrid,
} from "./renderer/drawing-model.js";

const COLOR_IDS = ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"];
const GROUP_COLORS = ["blue", "green", "purple", "orange", "red", "cyan", "pink", "yellow", "brown", "gray"];
const MARGIN = 80;
const GAP_X = 60;
const GAP_Y = 130;

function numOrUndef(v) {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function slugId(text, fallback = "node") {
  const s = String(text ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return s || fallback;
}

function normalizeColor(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  return COLOR_IDS.includes(s) ? s : "";
}

function normalizeShape(raw) {
  const s = String(raw ?? "").trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (["ellipse", "oval", "circle", "database", "db", "storage", "cylinder"].includes(s)) return "ellipse";
  if (["diamond", "decision"].includes(s)) return "diamond";
  if (["text", "note", "label", "caption"].includes(s)) return "text";
  return "rect";
}

function nodeSize(label, opts) {
  const lines = String(label ?? "").split("\n");
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const w = numOrUndef(opts.w) || Math.max(150, Math.min(250, 42 + Math.min(longest, 30) * 7.2));
  const charsPerLine = Math.max(8, Math.floor((w - 24) / 8.4));
  const lineCount = lines.reduce((sum, l) => sum + Math.max(1, Math.ceil(l.length / charsPerLine)), 0);
  const h = numOrUndef(opts.h) || Math.max(64, lineCount * 20 + 24);
  return { w, h };
}

function normalizeConnections(rawConnections) {
  return Array.isArray(rawConnections) ? rawConnections.filter((c) => c && typeof c === "object" && !Array.isArray(c)) : [];
}

/** Build an auto-laid-out drawing scene from nodes, layers/groups and arrows. */
export function buildAiDrawing(spec = {}) {
  const input = spec && typeof spec === "object" ? spec : {};
  const rawNodes = Array.isArray(input.nodes) ? input.nodes : [];
  const scene = emptyDrawing();
  const usedIds = new Set();
  const aliases = new Map();
  const nodes = [];
  const groupOrder = [];
  const groupColors = new Map();

  for (let i = 0; i < rawNodes.length; i++) {
    const item = rawNodes[i];
    const raw = typeof item === "string" ? { label: item } : (item && typeof item === "object" && !Array.isArray(item) ? item : null);
    if (!raw) continue;
    const label = String(raw.label ?? raw.text ?? raw.name ?? raw.id ?? `Node ${i + 1}`).trim() || `Node ${i + 1}`;
    const rawId = String(raw.id ?? raw.key ?? slugId(label, `node-${i + 1}`)).trim() || `node-${i + 1}`;
    let id = rawId;
    let suffix = 2;
    while (usedIds.has(id)) id = `${rawId}-${suffix++}`;
    usedIds.add(id);
    const group = String(raw.group ?? raw.layer ?? raw.row ?? "").trim();
    if (group && !groupOrder.includes(group)) {
      groupOrder.push(group);
      groupColors.set(group, GROUP_COLORS[(groupOrder.length - 1) % GROUP_COLORS.length]);
    }
    const shape = normalizeShape(raw.shape ?? raw.kind);
    const { w, h } = nodeSize(label, raw);
    const color = normalizeColor(raw.color) || (group ? groupColors.get(group) : GROUP_COLORS[nodes.length % GROUP_COLORS.length]) || "blue";
    const node = {
      id, rawId, label, group, shape, color,
      w, h,
      manualX: raw.x === null || raw.x === undefined || raw.x === "" ? undefined : Number(raw.x),
      manualY: raw.y === null || raw.y === undefined || raw.y === "" ? undefined : Number(raw.y),
      x: 0, y: 0,
    };
    nodes.push(node);
    aliases.set(rawId, id);
    aliases.set(rawId.toLowerCase(), id);
  }

  // Group nodes into layer rows (wrapping very long groups), then lay rows
  // out vertically and centre each row horizontally.
  const rows = [];
  const maxPerRow = Math.max(2, Math.min(8, Number(input.maxPerRow) || 6));
  const byGroup = new Map();
  for (const node of nodes) {
    const key = node.group || "";
    if (!byGroup.has(key)) byGroup.set(key, []);
    byGroup.get(key).push(node);
  }
  for (const [group, list] of byGroup) {
    for (let i = 0; i < list.length; i += maxPerRow) {
      const chunk = list.slice(i, i + maxPerRow);
      const rowW = chunk.reduce((sum, n) => sum + n.w, 0) + GAP_X * Math.max(0, chunk.length - 1);
      const rowH = Math.max(...chunk.map((n) => n.h));
      rows.push({ group: i === 0 ? group : "", nodes: chunk, w: rowW, h: rowH });
    }
  }
  const title = String(input.title ?? "").trim();
  let y = title ? 112 : 64;
  if (title) addText(scene, { x: MARGIN, y: 26, text: title, fontSize: 22, fontWeight: "bold" });
  const maxRowW = rows.length ? Math.max(...rows.map((r) => r.w)) : 0;
  const rowStarts = [];
  for (const row of rows) {
    const startX = MARGIN + Math.max(0, (maxRowW - row.w) / 2);
    rowStarts.push(startX);
    if (row.group) addText(scene, { x: startX, y: y - 32, text: row.group, fontSize: 13, fontWeight: "bold", stroke: "gray" });
    let x = startX;
    for (const node of row.nodes) {
      node.x = Number.isFinite(node.manualX) ? node.manualX : x;
      node.y = Number.isFinite(node.manualY) ? node.manualY : y;
      x += node.w + GAP_X;
    }
    y += row.h + GAP_Y;
  }

  const elementsById = new Map();
  for (const node of nodes) {
    let el;
    if (node.shape === "text") {
      el = addText(scene, { id: node.id, x: node.x, y: node.y, w: node.w, h: node.h, text: node.label, fontSize: 15 });
    } else {
      el = addShape(scene, node.shape, {
        id: node.id,
        x: node.x,
        y: node.y,
        w: node.w,
        h: node.h,
        text: node.label,
        fontSize: 15,
        stroke: node.color,
        fill: node.color,
        rounded: node.shape === "rect",
        strokeWidth: 2.5,
      });
    }
    elementsById.set(node.id, { node, el });
  }

  const skippedConnections = [];
  let connectionCount = 0;
  for (const conn of normalizeConnections(input.connections)) {
    const fromRaw = String(conn.from ?? conn.source ?? "").trim();
    const toRaw = String(conn.to ?? conn.target ?? "").trim();
    const fromId = aliases.get(fromRaw) || aliases.get(fromRaw.toLowerCase());
    const toId = aliases.get(toRaw) || aliases.get(toRaw.toLowerCase());
    if (!fromId || !toId) {
      skippedConnections.push({ from: fromRaw, to: toRaw, reason: "unknown node id" });
      continue;
    }
    const from = elementsById.get(fromId).node;
    const to = elementsById.get(toId).node;
    let fromSide = conn.fromSide || conn.side;
    let toSide = conn.toSide || conn.side;
    if (!fromSide || !toSide) {
      const dx = (to.x + to.w / 2) - (from.x + from.w / 2);
      const dy = (to.y + to.h / 2) - (from.y + from.h / 2);
      const auto = Math.abs(dy) >= Math.abs(dx)
        ? (dy >= 0 ? ["bottom", "top"] : ["top", "bottom"])
        : (dx >= 0 ? ["right", "left"] : ["left", "right"]);
      fromSide = fromSide || auto[0];
      toSide = toSide || auto[1];
    }
    const style = ["solid", "dashed", "dotted"].includes(conn.style) ? conn.style : "solid";
    const route = ["straight", "orthogonal", "curved"].includes(conn.route) ? conn.route : "orthogonal";
    const color = normalizeColor(conn.color);
    const label = String(conn.label ?? conn.text ?? "").trim();
    addArrow(scene, {
      from: { id: fromId, side: fromSide },
      to: { id: toId, side: toSide },
      stroke: color || "default",
      strokeStyle: style,
      route,
      strokeWidth: 2.5,
      headStart: conn.bidirectional === true,
      headEnd: conn.headEnd !== false,
      ...(label ? { text: label, fontSize: 13 } : {}),
    });
    connectionCount++;
  }

  setDrawingFullWidth(scene, input.fullWidth !== false);
  if (input.grid === true) setDrawingGrid(scene, true);
  return { scene, nodeCount: nodes.length, connectionCount, skippedConnections };
}
