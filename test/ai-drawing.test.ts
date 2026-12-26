import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAiDrawing } from "../electron/ai-drawing.js";
import { parseDrawingBlock, serializeDrawingBlock } from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";

const spec = {
  title: "E-commerce Architecture",
  nodes: [
    { id: "web", label: "Web Storefront", group: "Clients", color: "blue" },
    { id: "mobile", label: "Mobile App", group: "Clients", color: "blue" },
    { id: "gateway", label: "API Gateway", group: "Edge", color: "purple" },
    { id: "catalog", label: "Catalog Service", group: "Services", color: "green" },
    { id: "orders", label: "Order Service", group: "Services", color: "green" },
    { id: "db", label: "PostgreSQL", group: "Data", shape: "ellipse", color: "orange" },
    { id: "search", label: "Search / Elasticsearch", group: "Data", shape: "ellipse", color: "orange" },
    { id: "events", label: "Event Bus", group: "Async", shape: "diamond", color: "red" },
  ],
  connections: [
    { from: "web", to: "gateway", label: "HTTPS" },
    { from: "mobile", to: "gateway", label: "HTTPS" },
    { from: "gateway", to: "catalog", label: "REST" },
    { from: "gateway", to: "orders", label: "REST" },
    { from: "catalog", to: "db", route: "orthogonal" },
    { from: "orders", to: "db", route: "orthogonal" },
    { from: "orders", to: "events", label: "order.created", style: "dashed", bidirectional: true },
    { from: "events", to: "search", route: "curved", color: "cyan" },
  ],
};

test("AI drawing builds a layered architecture scene with bound shapes and arrows", () => {
  const out = buildAiDrawing(spec);
  assert.equal(out.nodeCount, 8);
  assert.equal(out.connectionCount, 8);
  assert.deepEqual(out.skippedConnections, []);
  const scene = out.scene;
  assert.equal(scene.type, "drawing");
  assert.equal(scene.full_width, true);
  const shapes = scene.elements.filter((e: any) => ["rect", "ellipse", "diamond"].includes(e.type));
  const arrows = scene.elements.filter((e: any) => e.type === "arrow");
  const texts = scene.elements.filter((e: any) => e.type === "text");
  assert.equal(shapes.length, 8);
  assert.equal(arrows.length, 8);
  assert.ok(texts.some((t: any) => t.text === "E-commerce Architecture"), "drawing title text exists");
  assert.ok(texts.some((t: any) => t.text === "Clients"), "group label exists");
  assert.equal(shapes.find((s: any) => s.text === "API Gateway")?.stroke, "purple");
  assert.equal(shapes.find((s: any) => s.text === "PostgreSQL")?.type, "ellipse");
  assert.equal(shapes.find((s: any) => s.text === "Event Bus")?.type, "diamond");

  // Nodes in a group share a row; later groups are below earlier groups.
  const byText = (label: string): any => shapes.find((s: any) => s.text === label);
  assert.equal(byText("Web Storefront").y, byText("Mobile App").y);
  assert.ok(byText("API Gateway").y > byText("Web Storefront").y);
  assert.ok(byText("Catalog Service").y > byText("API Gateway").y);
  assert.ok(byText("PostgreSQL").y > byText("Catalog Service").y);

  const httpArrow = arrows.find((a: any) => a.text === "HTTPS")!;
  assert.ok(httpArrow, "arrow label stored");
  assert.equal(httpArrow.from!.id, byText("Web Storefront").id);
  assert.equal(httpArrow.to!.id, byText("API Gateway").id);
  assert.equal(httpArrow.route, "orthogonal");
  const eventArrow = arrows.find((a: any) => a.text === "order.created")!;
  assert.equal(eventArrow.strokeStyle, "dashed");
  assert.equal(eventArrow.headStart, true);
  const curved = arrows.find((a: any) => a.stroke === "cyan")!;
  assert.equal(curved.route, "curved");
  const arrowWithEdge = arrows.find((a: any) => a.strokeStyle === "dotted");
  assert.equal(arrowWithEdge, undefined);
});

test("built drawing serializes to a compact baseless-drawing block and renders labels in SVG", () => {
  const out = buildAiDrawing(spec);
  const packed = serializeDrawingBlock(out.scene);
  const parsed = parseDrawingBlock(packed);
  assert.ok(parsed, "serialized drawing parses");
  assert.equal(parsed.elements.filter((e: any) => e.type === "arrow").length, 8);
  const svg = renderDrawingSvg(parsed, { exportMode: true, palette: undefined, background: "#fffdf8", ink: "#1e1e1e" });
  assert.match(svg, /^<svg /);
  assert.match(svg, /E-commerce Architecture/);
  assert.match(svg, /API Gateway/);
  assert.match(svg, /HTTPS/);
});

test("AI drawing tolerates string nodes, manual coordinates, missing connections and fullWidth/grid options", () => {
  const out = buildAiDrawing({
    nodes: [
      "Client",
      { id: "api", label: "API", x: 400, y: 300, w: 200, h: 90 },
    ],
    connections: [
      { from: "client", to: "api", style: "dotted", route: "straight" },
      { from: "client", to: "missing" },
    ],
    fullWidth: false,
    grid: true,
  });
  assert.equal(out.nodeCount, 2);
  assert.equal(out.connectionCount, 1);
  assert.equal(out.skippedConnections.length, 1);
  assert.equal(out.scene.full_width, undefined);
  assert.equal(out.scene.grid, true);
  const api = out.scene.elements.find((e: any) => e.type === "rect" && e.text === "API")!;
  assert.deepEqual({ x: api.x, y: api.y, w: api.w, h: api.h }, { x: 400, y: 300, w: 200, h: 90 });
  const arrow = out.scene.elements.find((e: any) => e.type === "arrow")!;
  assert.equal(arrow.strokeStyle, "dotted");
  assert.equal(arrow.route, "straight");
});
