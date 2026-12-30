// Import/export bridge between Baseless drawing scenes and the Excalidraw
// scene JSON format (.excalidraw). Supports the editable element types both
// formats share: shapes, text, lines/arrows, freehand strokes and links.
import {
  emptyDrawing, addShape, addText, addFreehand, addArrow, addLine, addLink,
  setShapeText, connectorPoints, normalizeDrawingColorMode,
} from "./drawing-model.js";

const DEFAULTS = {
  stroke: "#1e1e1e",
  fill: "transparent",
  strokeWidth: 2.5,
  strokeStyle: "solid",
  sloppiness: 1,
  opacity: 1,
  fontSize: 18,
  fontWeight: "normal",
};

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function color(v, fallback) {
  return typeof v === "string" && v.trim() && v !== "transparent" ? v : fallback;
}
function normStrokeStyle(v) {
  return v === "dashed" || v === "dotted" ? v : "solid";
}
function normSloppiness(v) {
  const n = num(v, 1);
  return n === 0 || n === 2 ? n : 1;
}
function deg(rad) {
  const d = num(rad, 0) * 180 / Math.PI;
  const wrapped = ((d % 360) + 540) % 360 - 180;
  return Math.round(wrapped * 10) / 10;
}
function rad(degval) {
  return num(degval, 0) * Math.PI / 180;
}
function opacity100(v) {
  const n = num(v, 1);
  return Math.round(Math.max(0, Math.min(1, n)) * 100);
}
function seedFor(id) {
  let h = 2166136261;
  for (let i = 0; i < String(id).length; i++) {
    h ^= String(id).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483647 || 1;
}
function baseElement(kind, id, x, y, w, h, style = {}) {
  return {
    id: String(id),
    type: kind,
    x: Math.round(num(x) * 10) / 10,
    y: Math.round(num(y) * 10) / 10,
    width: Math.max(1, Math.round(num(w, 1) * 10) / 10),
    height: Math.max(1, Math.round(num(h, 1) * 10) / 10),
    angle: rad(style.rotation),
    strokeColor: style.stroke || DEFAULTS.stroke,
    backgroundColor: style.fill || DEFAULTS.fill,
    fillStyle: "solid",
    strokeWidth: num(style.strokeWidth, DEFAULTS.strokeWidth),
    strokeStyle: normStrokeStyle(style.strokeStyle),
    roughness: normSloppiness(style.sloppiness),
    opacity: opacity100(style.opacity),
    seed: seedFor(id),
    version: 1,
    versionNonce: seedFor(`${id}-nonce`),
    isDeleted: false,
    boundElements: [],
    groupIds: [],
    frameId: null,
    updated: 1,
    link: null,
    locked: false,
  };
}

function parseInput(input) {
  if (input && typeof input === "object") return input;
  if (typeof input !== "string") return null;
  const text = input.trim();
  if (!text) return null;
  try {
    const obj = JSON.parse(text);
    return obj && typeof obj === "object" ? obj : null;
  } catch {
    return null;
  }
}

/** Convert an Excalidraw scene (JSON string or object) to a Baseless drawing. */
export function excalidrawToDrawing(input) {
  const data = parseInput(input);
  if (!data || data.type !== "excalidraw" || !Array.isArray(data.elements)) return null;
  const scene = emptyDrawing();
  const byId = new Map();
  const pendingBoundText = [];
  let skipped = 0;
  for (const el of data.elements) {
    if (!el || typeof el !== "object" || el.isDeleted) continue;
    const id = typeof el.id === "string" && el.id ? el.id : undefined;
    const style = {
      stroke: color(el.strokeColor, DEFAULTS.stroke),
      fill: color(el.backgroundColor, DEFAULTS.fill),
      strokeWidth: num(el.strokeWidth, DEFAULTS.strokeWidth),
      strokeStyle: normStrokeStyle(el.strokeStyle),
      sloppiness: normSloppiness(el.roughness),
      opacity: num(el.opacity, 100) / 100,
      rotation: deg(el.angle),
    };
    try {
      if (el.type === "rectangle" || el.type === "ellipse" || el.type === "diamond") {
        const type = el.type === "rectangle" ? "rect" : el.type;
        const out = addShape(scene, type, {
          id, x: el.x, y: el.y, w: el.width, h: el.height, ...style,
          rounded: type === "rect" && el.roundness != null,
        });
        if (el.customData && el.customData.baselessLink) {
          const info = el.customData.baselessLink;
          const idx = scene.elements.indexOf(out);
          if (idx >= 0) scene.elements.splice(idx, 1);
          const link = addLink(scene, {
            id, kind: info.kind, target: info.target, label: info.label || "",
            x: el.x, y: el.y, w: el.width, h: el.height,
            stroke: style.stroke, fill: style.fill, opacity: style.opacity, rotation: style.rotation,
          });
          byId.set(out.id, link);
          continue;
        }
        byId.set(out.id, out);
      } else if (el.type === "text") {
        const out = addText(scene, {
          id, x: el.x, y: el.y, w: el.width, h: el.height,
          text: String(el.text || ""),
          fontSize: num(el.fontSize, DEFAULTS.fontSize),
          fontWeight: num(el.fontWeight, 400) >= 600 ? "bold" : "normal",
          stroke: style.stroke, opacity: style.opacity, rotation: style.rotation,
        });
        if (el.containerId) pendingBoundText.push({ containerId: el.containerId, el, out });
        byId.set(out.id, out);
      } else if (el.type === "arrow" || el.type === "line") {
        const pts = (Array.isArray(el.points) ? el.points : []).map((p) => [num(el.x) + num(p?.[0]), num(el.y) + num(p?.[1])]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
        if (pts.length < 2) { skipped++; continue; }
        const props = {
          id, from: { x: pts[0][0], y: pts[0][1] }, to: { x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] },
          waypoints: pts.slice(1, -1), ...style,
          route: el.roundness != null ? "curved" : "straight",
        };
        const out = el.type === "arrow"
          ? addArrow(scene, { ...props, headStart: !!el.startArrowhead, headEnd: el.endArrowhead !== null })
          : addLine(scene, props);
        byId.set(out.id, out);
      } else if (el.type === "freedraw") {
        const pts = (Array.isArray(el.points) ? el.points : []).map((p) => [num(el.x) + num(p?.[0]), num(el.y) + num(p?.[1])]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
        if (pts.length < 2) { skipped++; continue; }
        const out = addFreehand(scene, {
          id, points: pts, stroke: style.stroke, strokeWidth: style.strokeWidth,
          strokeStyle: style.strokeStyle, opacity: style.opacity, rotation: style.rotation,
        });
        byId.set(out.id, out);
      } else {
        skipped++;
      }
    } catch {
      skipped++;
    }
  }
  for (const item of pendingBoundText) {
    const target = byId.get(item.containerId);
    if (target && ["rect", "ellipse", "diamond"].includes(target.type)) {
      setShapeText(scene, target.id, String(item.el.text || ""), {
        fontSize: num(item.el.fontSize, DEFAULTS.fontSize),
        fontWeight: num(item.el.fontWeight, 400) >= 600 ? "bold" : "normal",
        textAlign: item.el.textAlign === "left" || item.el.textAlign === "right" ? item.el.textAlign : "center",
      });
      const idx = scene.elements.indexOf(item.out);
      if (idx >= 0) scene.elements.splice(idx, 1);
    }
  }
  const bg = String(data.appState?.viewBackgroundColor || "").toLowerCase();
  if (bg === "#ffffff" || bg === "#fff") scene.colorMode = "light";
  else if (bg === "#121212" || bg === "#1e1e1e" || bg === "#12141a") scene.colorMode = "dark";
  const mode = normalizeDrawingColorMode(scene.colorMode);
  if (mode === "theme") delete scene.colorMode;
  return { scene, skipped };
}

/** Convert a Baseless drawing scene to an Excalidraw scene object. */
export function drawingToExcalidraw(scene) {
  const elements = [];
  const source = scene && Array.isArray(scene.elements) ? scene.elements : [];
  for (const el of source) {
    if (!el || !el.id) continue;
    const style = {
      stroke: el.stroke, fill: el.fill, strokeWidth: el.strokeWidth, strokeStyle: el.strokeStyle,
      sloppiness: el.sloppiness, opacity: el.opacity ?? DEFAULTS.opacity, rotation: el.rotation,
    };
    if (el.type === "rect" || el.type === "ellipse" || el.type === "diamond") {
      const kind = el.type === "rect" ? "rectangle" : el.type;
      const shape = baseElement(kind, el.id, el.x, el.y, el.w, el.h, style);
      if (el.type === "rect" && el.rounded) shape.roundness = { type: 3 };
      if (el.text) {
        const textId = `${el.id}-text`;
        const text = baseElement("text", textId, el.x + 8, el.y + 8, Math.max(20, el.w - 16), Math.max(20, el.h - 16), { ...style, stroke: el.stroke });
        delete text.angle;
        Object.assign(text, {
          text: el.text, originalText: el.text, fontSize: el.fontSize || DEFAULTS.fontSize,
          fontFamily: 1, textAlign: el.textAlign || "center", verticalAlign: "middle",
          containerId: el.id, lineHeight: 1.25, autoResize: true,
          fontWeight: el.fontWeight === "bold" ? 700 : 400,
        });
        shape.boundElements.push({ type: "text", id: textId });
        elements.push(shape, text);
      } else {
        elements.push(shape);
      }
    } else if (el.type === "text") {
      const text = baseElement("text", el.id, el.x, el.y, el.w, el.h, { ...style, stroke: el.stroke, rotation: el.rotation });
      delete text.angle;
      if (el.rotation) text.angle = rad(el.rotation);
      Object.assign(text, {
        text: el.text || "", originalText: el.text || "", fontSize: el.fontSize || DEFAULTS.fontSize,
        fontFamily: 1, textAlign: el.textAlign || "left", verticalAlign: "top", containerId: null,
        lineHeight: 1.25, autoResize: true, fontWeight: el.fontWeight === "bold" ? 700 : 400,
      });
      elements.push(text);
    } else if (el.type === "arrow" || el.type === "line") {
      const pts = connectorPoints(scene, el);
      if (!pts.length) continue;
      const x = pts[0][0], y = pts[0][1];
      let minX = x, minY = y, maxX = x, maxY = y;
      for (const p of pts) { minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]); maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]); }
      const line = baseElement(el.type, el.id, x, y, Math.max(1, maxX - minX), Math.max(1, maxY - minY), style);
      Object.assign(line, {
        points: pts.map((p) => [p[0] - x, p[1] - y]), lastCommittedPoint: null,
        startBinding: null, endBinding: null,
        startArrowhead: el.type === "arrow" && el.headStart ? "arrow" : null,
        endArrowhead: el.type === "arrow" && el.headEnd !== false ? "arrow" : null,
      });
      if (el.route !== "straight") line.roundness = { type: 2 };
      elements.push(line);
    } else if (el.type === "freehand") {
      const pts = Array.isArray(el.points) ? el.points : [];
      if (!pts.length) continue;
      const x = el.x, y = el.y;
      const line = baseElement("freedraw", el.id, x, y, el.w, el.h, style);
      Object.assign(line, {
        points: pts.map((p) => [num(p[0]) - x, num(p[1]) - y]),
        pressures: pts.map(() => 0.5), simulatePressure: true,
      });
      elements.push(line);
    } else if (el.type === "link") {
      const box = baseElement("rectangle", el.id, el.x, el.y, el.w, el.h, {
        ...style, stroke: el.stroke, fill: el.fill, opacity: el.opacity, rotation: el.rotation,
      });
      box.customData = { baselessLink: { kind: el.kind, target: el.target, label: el.label || "" } };
      box.roundness = { type: 3 };
      elements.push(box);
      if (el.label) {
        const textId = `${el.id}-label`;
        const text = baseElement("text", textId, el.x + 8, el.y + 8, Math.max(20, el.w - 16), Math.max(20, el.h - 16), { stroke: el.stroke });
        delete text.angle;
        Object.assign(text, {
          text: el.label, originalText: el.label, fontSize: 16, fontFamily: 1, textAlign: "center",
          verticalAlign: "middle", containerId: el.id, lineHeight: 1.25, autoResize: true, fontWeight: 400,
        });
        box.boundElements.push({ type: "text", id: textId });
        elements.push(text);
      }
    }
  }
  const dark = scene?.colorMode === "dark";
  return {
    type: "excalidraw",
    version: 2,
    source: "https://baseless.local",
    elements,
    appState: { viewBackgroundColor: dark ? "#121212" : scene?.colorMode === "light" ? "#ffffff" : "#12141a", gridSize: scene?.grid ? 20 : null },
    files: {},
  };
}

export function serializeExcalidraw(scene) {
  return JSON.stringify(drawingToExcalidraw(scene), null, 2);
}
