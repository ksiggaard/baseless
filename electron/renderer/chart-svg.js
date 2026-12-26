// Pure SVG chart renderer for database-backed chart blocks. Supports bar,
// line, stacked bar, pie, donut, radar, scatter, bubble and mixed charts.
import { chartPaletteColors } from "./chart-model.js";

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function fmt(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0";
  if (Math.abs(v) >= 1000) return v.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return String(Math.round(v * 100) / 100);
}
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : lo)); }
function niceMax(v) {
  const n = Math.max(1, Math.abs(v));
  const pow = 10 ** Math.floor(Math.log10(n));
  const frac = n / pow;
  const nice = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 5 ? 5 : 10;
  return nice * pow;
}
function truncate(s, max = 12) {
  const t = String(s ?? "");
  return t.length > max ? `${t.slice(0, Math.max(1, max - 1))}…` : t;
}
function tipAttrs(tip) {
  const label = [tip.title, tip.subtitle, ...(tip.rows || []).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join(" · ");
  return `data-chart-tip="${esc(JSON.stringify(tip))}" aria-label="${esc(label)}"`;
}
let chartClipSeq = 0;

function legendLayout(config, seriesNames, W, H) {
  const on = config.legend !== false && seriesNames.length > 0;
  const pos = config.legendPosition || "bottom";
  const base = { left: 52, top: 34, width: 556, height: 282 };
  if (!on) return { on: false, pos, plot: base, items: [] };
  if (pos === "right") return { on, pos, plot: { left: 44, top: 34, width: 438, height: 282 }, items: [] };
  if (pos === "left") return { on, pos, plot: { left: 150, top: 34, width: 454, height: 282 }, items: [] };
  if (pos === "top") return { on, pos, plot: { left: 52, top: 62, width: 556, height: 254 }, items: [] };
  return { on, pos, plot: { left: 52, top: 34, width: 556, height: 252 }, items: [] };
}

function renderLegend(names, colors, layout, W, H, textColor, mutedColor) {
  if (!layout.on) return "";
  const parts = [];
  if (layout.pos === "right" || layout.pos === "left") {
    const x = layout.pos === "right" ? W - 132 : 14;
    const y0 = layout.plot.top;
    names.forEach((name, i) => {
      const y = y0 + 18 + i * 20;
      if (y > H - 16) return;
      parts.push(`<g class="chart-legend-item" data-chart-series="${i}"><rect x="${x}" y="${y - 9}" width="10" height="10" rx="2" fill="${colors[i % colors.length]}"/><text x="${x + 16}" y="${y}" font-size="11" fill="${textColor}">${esc(truncate(name, 16))}</text></g>`);
    });
  } else {
    const y = layout.pos === "top" ? 22 : H - 16;
    let x = layout.plot.left;
    names.forEach((name, i) => {
      const label = truncate(name, 16);
      const w = 20 + label.length * 6.2 + 12;
      if (x + w > W - 20 && x > layout.plot.left) { x = layout.plot.left; }
      parts.push(`<g class="chart-legend-item" data-chart-series="${i}"><rect x="${x}" y="${y - 9}" width="10" height="10" rx="2" fill="${colors[i % colors.length]}"/><text x="${x + 15}" y="${y}" font-size="11" fill="${textColor}">${esc(label)}</text></g>`);
      x += w + 8;
    });
  }
  return `<g class="chart-legend" data-position="${esc(layout.pos)}">${parts.join("")}</g>`;
}

function axesAndGrid(plot, opts, yMin, yMax, categories, xLabels = null) {
  const { text, muted, grid, axis } = opts;
  const out = [];
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const t = i / ticks;
    const y = plot.top + plot.height - t * plot.height;
    const v = yMin + (yMax - yMin) * t;
    out.push(`<line x1="${plot.left}" y1="${y.toFixed(1)}" x2="${plot.left + plot.width}" y2="${y.toFixed(1)}" stroke="${grid}" stroke-width="1" opacity="0.65"/>`);
    out.push(`<text x="${plot.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="${muted}">${esc(fmt(v))}</text>`);
  }
  out.push(`<line x1="${plot.left}" y1="${plot.top + plot.height}" x2="${plot.left + plot.width}" y2="${plot.top + plot.height}" stroke="${axis}" stroke-width="1.2"/>`);
  out.push(`<line x1="${plot.left}" y1="${plot.top}" x2="${plot.left}" y2="${plot.top + plot.height}" stroke="${axis}" stroke-width="1.2"/>`);
  const labels = xLabels || categories;
  if (labels && labels.length) {
    const step = plot.width / labels.length;
    labels.forEach((label, i) => {
      const x = plot.left + step * (i + 0.5);
      out.push(`<text x="${x.toFixed(1)}" y="${plot.top + plot.height + 16}" text-anchor="middle" font-size="10" fill="${muted}">${esc(truncate(label, Math.max(4, Math.min(12, Math.floor(step / 6.5)))))}</text>`);
    });
  }
  return out.join("");
}

function renderCategoryChart(model, config, opts, W, H) {
  const colors = opts.colors;
  const { text, muted, grid, axis } = opts;
  const names = model.series.map((s) => s.name);
  const layout = legendLayout(config, names, W, H);
  const plot = layout.plot;
  const allValues = model.series.flatMap((s) => s.values.map((v) => Number(v) || 0));
  const minVal = Math.min(0, ...allValues);
  const maxVal = Math.max(0, ...allValues);
  const stacked = config.type === "stacked" || config.stacked === true;
  const stackTotals = model.categories.map((_, ci) => model.series.reduce((sum, s) => sum + (Number(s.values[ci]) || 0), 0));
  const explicitY = model.zoom && Number.isFinite(model.zoom.yMin) && Number.isFinite(model.zoom.yMax);
  const yMaxRaw = explicitY ? model.zoom.yMax : niceMax(stacked ? Math.max(0, ...stackTotals) : maxVal);
  const yMinRaw = explicitY ? model.zoom.yMin : (minVal < 0 ? -niceMax(Math.abs(minVal)) : 0);
  const yMax = yMaxRaw > yMinRaw + 1e-9 ? yMaxRaw : yMinRaw + 1;
  const yMin = yMinRaw;
  const out = [];
  const marks = [];
  out.push(`<g class="chart-zoom-meta" data-zoom-kind="category" data-zoom-plot="${plot.left} ${plot.top} ${plot.width} ${plot.height}" data-zoom-cat-start="${Number(model.zoom?.i0) || 0}" data-zoom-cat-count="${model.categories.length}" data-zoom-y-min="${yMin}" data-zoom-y-max="${yMax}"></g>`);
  out.push(axesAndGrid(plot, opts, yMin, yMax, model.categories));
  const zeroY = plot.top + plot.height - ((0 - yMin) / Math.max(1e-9, yMax - yMin)) * plot.height;
  const yFor = (v) => plot.top + plot.height - ((v - yMin) / Math.max(1e-9, yMax - yMin)) * plot.height;
  const step = plot.width / model.categories.length;
  const types = model.type === "mixed"
    ? model.series.map((s) => s.type || "bar")
    : model.type === "line" ? model.series.map(() => "line") : model.series.map(() => "bar");
  if (stacked) {
    const barW = Math.min(42, step * 0.56);
    model.categories.forEach((_, ci) => {
      let pos = 0;
      const x = plot.left + step * ci + (step - barW) / 2;
      model.series.forEach((s, si) => {
        const v = Number(s.values[ci]) || 0;
        const baseY = yFor(pos >= 0 ? pos : 0);
        pos += v;
        const topY = yFor(pos);
        const h = Math.abs(topY - baseY);
        marks.push(`<rect class="chart-bar chart-series-${si}" data-chart-series="${si}" data-category="${esc(model.categories[ci])}" x="${x.toFixed(1)}" y="${Math.min(baseY, topY).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" fill="${colors[si % colors.length]}" ${tipAttrs({ title: model.categories[ci], subtitle: s.name, color: colors[si % colors.length], rows: [["Value", fmt(v)], ["Stack total", fmt(stackTotals[ci])]] })}/>`);
      });
    });
  } else {
    const barSeries = model.series.map((s, si) => ({ s, si })).filter(({ si }) => types[si] === "bar");
    if (barSeries.length) {
      const groupW = Math.min(step * 0.72, 260);
      const innerGap = 2;
      const barW = Math.max(2, (groupW - innerGap * (barSeries.length - 1)) / barSeries.length);
      model.categories.forEach((cat, ci) => {
        const startX = plot.left + step * ci + (step - groupW) / 2;
        barSeries.forEach(({ s, si }, bi) => {
          const v = Number(s.values[ci]) || 0;
          const y = yFor(v);
          const x = startX + bi * (barW + innerGap);
          marks.push(`<rect class="chart-bar chart-series-${si}" data-chart-series="${si}" data-category="${esc(cat)}" x="${x.toFixed(1)}" y="${Math.min(y, zeroY).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, Math.abs(zeroY - y)).toFixed(1)}" rx="2" fill="${colors[si % colors.length]}" ${tipAttrs({ title: cat, subtitle: s.name, color: colors[si % colors.length], rows: [["Value", fmt(v)]] })}/>`);
        });
      });
    }
  }
  // Line series (line chart or mixed chart line part).
  model.series.forEach((s, si) => {
    if (types[si] !== "line") return;
    const pts = s.values.map((v, ci) => [plot.left + step * (ci + 0.5), yFor(Number(v) || 0)]);
    const d = pts.map((p, i) => `${i ? "L" : "M"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
    marks.push(`<path class="chart-line chart-series-${si}" data-chart-series="${si}" d="${d}" fill="none" stroke="${colors[si % colors.length]}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`);
    pts.forEach((p, ci) => marks.push(`<circle class="chart-point chart-series-${si}" data-chart-series="${si}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.8" fill="${colors[si % colors.length]}" stroke="${opts.panel || "#fff"}" stroke-width="1.2" ${tipAttrs({ title: model.categories[ci], subtitle: s.name, color: colors[si % colors.length], rows: [["Value", fmt(s.values[ci])]] })}/>`));
  });
  const clipId = `chart-clip-${++chartClipSeq}`;
  out.push(`<defs><clipPath id="${clipId}"><rect x="${plot.left}" y="${plot.top}" width="${plot.width}" height="${plot.height}"/></clipPath></defs><g clip-path="url(#${clipId})">${marks.join("")}</g>`);
  // Axis labels.
  if (model.xLabel) out.push(`<text x="${plot.left + plot.width / 2}" y="${H - 4}" text-anchor="middle" font-size="10" fill="${muted}">${esc(model.xLabel)}</text>`);
  if (model.yLabel) out.push(`<text x="12" y="${plot.top + plot.height / 2}" transform="rotate(-90 12 ${plot.top + plot.height / 2})" text-anchor="middle" font-size="10" fill="${muted}">${esc(model.yLabel)}</text>`);
  return out.join("");
}

function renderPie(model, config, opts, W, H) {
  const colors = opts.colors;
  const { text, muted } = opts;
  const names = model.categories;
  const layout = legendLayout(config, names, W, H);
  const plot = layout.plot;
  const cx = plot.left + plot.width / 2;
  const cy = plot.top + plot.height / 2;
  const r = Math.min(plot.width, plot.height) * 0.42;
  const values = (model.series[0]?.values || []).map((v) => Math.max(0, Number(v) || 0));
  const total = values.reduce((a, b) => a + b, 0);
  const out = [];
  if (total <= 0) return `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="13" fill="${muted}">No positive values to chart</text>`;
  let angle = -Math.PI / 2;
  values.forEach((v, i) => {
    const slice = (v / total) * Math.PI * 2;
    const a0 = angle, a1 = angle + slice;
    angle = a1;
    const x0 = cx + Math.cos(a0) * r, y0 = cy + Math.sin(a0) * r;
    const x1 = cx + Math.cos(a1) * r, y1 = cy + Math.sin(a1) * r;
    const large = slice > Math.PI ? 1 : 0;
    const d = `M ${cx.toFixed(1)} ${cy.toFixed(1)} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
    const pct = Math.round((v / total) * 100);
    out.push(`<path class="chart-slice chart-series-${i}" data-chart-series="${i}" d="${d}" fill="${colors[i % colors.length]}" stroke="${opts.panel || "#fff"}" stroke-width="1.5" ${tipAttrs({ title: names[i], subtitle: model.series[0]?.name || "Share", color: colors[i % colors.length], rows: [["Value", fmt(v)], ["Share", `${pct}%`]] })}/>`);
  });
  if (model.type === "donut") {
    out.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r * 0.58).toFixed(1)}" fill="${opts.panel || "#fff"}"/>`);
    out.push(`<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="700" fill="${text}">${esc(fmt(total))}</text>`);
  }
  return out.join("");
}

function renderRadar(model, config, opts, W, H) {
  const colors = opts.colors;
  const { text, muted, grid, axis } = opts;
  const names = model.series.map((s) => s.name);
  const layout = legendLayout(config, names, W, H);
  const plot = layout.plot;
  const cx = plot.left + plot.width / 2;
  const cy = plot.top + plot.height / 2;
  const r = Math.min(plot.width, plot.height) * 0.40;
  const cats = model.categories;
  const n = Math.max(1, cats.length);
  const maxVal = Math.max(1, ...model.series.flatMap((s) => s.values.map((v) => Number(v) || 0)));
  const out = [];
  for (let ring = 1; ring <= 4; ring++) {
    const rr = r * (ring / 4);
    const pts = cats.map((_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      return `${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`;
    }).join(" ");
    out.push(`<polygon class="chart-radar-ring" points="${pts}" fill="none" stroke="${grid}" stroke-width="1" opacity="0.8"/>`);
  }
  cats.forEach((cat, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    out.push(`<line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${axis}" stroke-width="1" opacity="0.65"/>`);
    out.push(`<text x="${(cx + Math.cos(a) * (r + 18)).toFixed(1)}" y="${(cy + Math.sin(a) * (r + 18) + 3).toFixed(1)}" text-anchor="middle" font-size="10" fill="${muted}">${esc(truncate(cat, 10))}</text>`);
  });
  model.series.forEach((s, si) => {
    const vertices = cats.map((_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      const rr = r * clamp((Number(s.values[i]) || 0) / maxVal, 0, 1);
      return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
    });
    const pts = vertices.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    out.push(`<polygon class="chart-radar-area chart-series-${si}" data-chart-series="${si}" points="${pts}" fill="${colors[si % colors.length]}" fill-opacity="0.25" stroke="${colors[si % colors.length]}" stroke-width="2"/>`);
    vertices.forEach(([x, y], ci) => out.push(`<circle class="chart-point chart-series-${si}" data-chart-series="${si}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="${colors[si % colors.length]}" stroke="${opts.panel || "#fff"}" stroke-width="1.2" ${tipAttrs({ title: cats[ci], subtitle: s.name, color: colors[si % colors.length], rows: [["Value", fmt(s.values[ci])]] })}/>`));
  });
  return out.join("");
}

function renderXY(model, config, opts, W, H) {
  const colors = opts.colors;
  const { muted, grid, axis } = opts;
  const names = model.series.map((s) => s.name);
  const layout = legendLayout(config, names, W, H);
  const plot = layout.plot;
  const points = model.series.flatMap((s) => s.points);
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const zoomed = model.zoom && model.zoom.kind === "xy" && Number.isFinite(model.zoom.xMin) && Number.isFinite(model.zoom.xMax) && Number.isFinite(model.zoom.yMin) && Number.isFinite(model.zoom.yMax);
  let xMin, xMax, yMin, yMax;
  if (zoomed) {
    xMin = model.zoom.xMin; xMax = model.zoom.xMax; yMin = model.zoom.yMin; yMax = model.zoom.yMax;
  } else {
    xMin = Math.min(...xs); xMax = Math.max(...xs); yMin = Math.min(...ys); yMax = Math.max(...ys);
    if (xMin === xMax) { xMin -= 1; xMax += 1; }
    if (yMin === yMax) { yMin -= 1; yMax += 1; }
    const padX = (xMax - xMin) * 0.05, padY = (yMax - yMin) * 0.08;
    xMin -= padX; xMax += padX; yMin -= padY; yMax += padY;
  }
  if (xMin === xMax) { xMin -= 1; xMax += 1; }
  if (yMin === yMax) { yMin -= 1; yMax += 1; }
  const sizes = points.map((p) => p.size || 1);
  const maxSize = Math.max(1, ...sizes);
  const xFor = (v) => plot.left + ((v - xMin) / (xMax - xMin)) * plot.width;
  const yFor = (v) => plot.top + plot.height - ((v - yMin) / (yMax - yMin)) * plot.height;
  const out = [];
  out.push(`<g class="chart-zoom-meta" data-zoom-kind="xy" data-zoom-plot="${plot.left} ${plot.top} ${plot.width} ${plot.height}" data-zoom-x-min="${xMin}" data-zoom-x-max="${xMax}" data-zoom-y-min="${yMin}" data-zoom-y-max="${yMax}"></g>`);
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const y = plot.top + plot.height - t * plot.height;
    const v = yMin + (yMax - yMin) * t;
    out.push(`<line x1="${plot.left}" y1="${y.toFixed(1)}" x2="${plot.left + plot.width}" y2="${y.toFixed(1)}" stroke="${grid}" stroke-width="1" opacity="0.65"/>`);
    out.push(`<text x="${plot.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="${muted}">${esc(fmt(v))}</text>`);
    const x = plot.left + t * plot.width;
    const xv = xMin + (xMax - xMin) * t;
    out.push(`<text x="${x.toFixed(1)}" y="${plot.top + plot.height + 16}" text-anchor="middle" font-size="10" fill="${muted}">${esc(fmt(xv))}</text>`);
  }
  out.push(`<line x1="${plot.left}" y1="${plot.top}" x2="${plot.left}" y2="${plot.top + plot.height}" stroke="${axis}" stroke-width="1.2"/>`);
  out.push(`<line x1="${plot.left}" y1="${plot.top + plot.height}" x2="${plot.left + plot.width}" y2="${plot.top + plot.height}" stroke="${axis}" stroke-width="1.2"/>`);
  model.series.forEach((s, si) => {
    for (const p of s.points) {
      const r = config.type === "bubble" ? 4 + 14 * Math.sqrt(clamp((p.size || 0) / maxSize, 0, 1)) : 5.5;
      const rows = [["X", fmt(p.x)], ["Y", fmt(p.y)]];
      if (config.type === "bubble") rows.push(["Size", fmt(p.size)]);
      out.push(`<circle class="chart-point chart-series-${si}" data-chart-series="${si}" cx="${xFor(p.x).toFixed(1)}" cy="${yFor(p.y).toFixed(1)}" r="${r.toFixed(1)}" fill="${colors[si % colors.length]}" fill-opacity="${config.type === "bubble" ? 0.55 : 0.85}" stroke="${colors[si % colors.length]}" stroke-width="1.3" ${tipAttrs({ title: p.label || s.name, subtitle: s.name, color: colors[si % colors.length], rows })}/>`);
    }
  });
  if (model.xLabel) out.push(`<text x="${plot.left + plot.width / 2}" y="${H - 4}" text-anchor="middle" font-size="10" fill="${muted}">${esc(model.xLabel)}</text>`);
  if (model.yLabel) out.push(`<text x="12" y="${plot.top + plot.height / 2}" transform="rotate(-90 12 ${plot.top + plot.height / 2})" text-anchor="middle" font-size="10" fill="${muted}">${esc(model.yLabel)}</text>`);
  return out.join("");
}

/** Render a chart model returned by buildChartData into a standalone SVG string. */
export function renderChartSvg(model, configInput, opts = {}) {
  if (!model || !model.ok) {
    const msg = model && model.error ? model.error : "No chart data";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" class="chart-svg" role="img"><rect width="640" height="360" fill="none"/><text x="320" y="184" text-anchor="middle" font-size="13" fill="${esc(opts.muted || "#888")}">${esc(msg)}</text></svg>`;
  }
  const config = model.config || configInput || {};
  let viewModel = model;
  const zoom = opts.zoom && typeof opts.zoom === "object" ? opts.zoom : null;
  if (model.ok && zoom) {
    if (model.kind === "category" && zoom.kind === "category" && Array.isArray(model.categories) && model.categories.length) {
      const last = model.categories.length - 1;
      const i0 = Math.max(0, Math.min(last, Math.floor(Number(zoom.i0) || 0)));
      const i1 = Math.max(i0, Math.min(last, Math.floor(Number.isFinite(Number(zoom.i1)) ? Number(zoom.i1) : last)));
      viewModel = {
        ...model,
        categories: model.categories.slice(i0, i1 + 1),
        series: model.series.map((s) => ({ ...s, values: s.values.slice(i0, i1 + 1) })),
        zoom: { ...zoom, kind: "category", i0, i1 },
      };
    } else if (model.kind === "xy" && zoom.kind === "xy") {
      const xMin = Number(zoom.xMin), xMax = Number(zoom.xMax), yMin = Number(zoom.yMin), yMax = Number(zoom.yMax);
      if ([xMin, xMax, yMin, yMax].every(Number.isFinite) && xMin !== xMax && yMin !== yMax) {
        const series = model.series
          .map((s) => ({ ...s, points: (s.points || []).filter((p) => p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax) }))
          .filter((s) => s.points.length);
        if (!series.length) {
          return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" class="chart-svg" role="img" aria-label="Zoomed chart"><text x="320" y="184" text-anchor="middle" font-size="13" fill="${esc(opts.muted || "#888")}">No points in this region — reset zoom to start over</text></svg>`;
        }
        viewModel = { ...model, series, zoom: { kind: "xy", xMin, xMax, yMin, yMax } };
      }
    }
  }
  const W = 640, H = 360;
  const colors = Array.isArray(opts.colors) && opts.colors.length ? opts.colors : chartPaletteColors(config.palette, null);
  const theme = {
    text: opts.text || "var(--text)",
    muted: opts.muted || "var(--muted)",
    grid: opts.grid || "var(--line)",
    axis: opts.axis || "var(--line-strong)",
    panel: opts.panel || "var(--panel)",
  };
  const drawOpts = { ...theme, colors };
  const legendNames = viewModel.kind === "xy"
    ? viewModel.series.map((s) => s.name)
    : config.type === "pie" || config.type === "donut" || config.type === "radar"
      ? (config.type === "radar" ? viewModel.series.map((s) => s.name) : viewModel.categories)
      : viewModel.series.map((s) => s.name);
  const layout = legendLayout(config, legendNames, W, H);
  let body = "";
  if (viewModel.kind === "xy") body = renderXY(viewModel, config, drawOpts, W, H);
  else if (config.type === "pie" || config.type === "donut") body = renderPie(viewModel, config, drawOpts, W, H);
  else if (config.type === "radar") body = renderRadar(viewModel, config, drawOpts, W, H);
  else body = renderCategoryChart(viewModel, config, drawOpts, W, H);
  const legend = renderLegend(legendNames, colors, layout, W, H, theme.text, theme.muted);
  const title = config.title
    ? `<text x="${W / 2}" y="20" text-anchor="middle" font-size="14" font-weight="700" fill="${theme.text}">${esc(config.title)}</text>`
    : "";
  const label = config.title || `${config.type} chart`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="${esc(label)}">${title}${body}${legend}</svg>`;
}
