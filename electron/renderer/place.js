// Pure helpers for the "place" property type: storing a coordinate + label as
// a plain string value ('Label @ lat,lng' or 'lat,lng') and the slippy-map
// tile math used by the keyless OpenStreetMap picker overlay.

function validLat(n) { return Number.isFinite(n) && n >= -90 && n <= 90; }
function validLng(n) { return Number.isFinite(n) && n >= -180 && n <= 180; }

/** Parse a stored place value: "Label @ lat,lng" or "lat,lng". */
export function parsePlace(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const at = s.lastIndexOf("@");
  let label = "";
  let coordText = s;
  if (at >= 0) {
    label = s.slice(0, at).trim();
    coordText = s.slice(at + 1).trim();
  }
  const m = /^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/.exec(coordText);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  if (!validLat(lat) || !validLng(lng)) return null;
  return { lat, lng, label };
}

function round5(n) { return Math.round(n * 1e5) / 1e5; }

/** Format a place as the stored string (5-decimal coordinates). */
export function formatPlace(p) {
  if (!p || !validLat(p.lat) || !validLng(p.lng)) return "";
  const coords = `${round5(p.lat)},${round5(p.lng)}`;
  const label = String(p.label ?? "").trim();
  return label ? `${label} @ ${coords}` : coords;
}

/** Parse free-typed coordinates: decimal ("55.67, 12.56", "55.67 12.56",
 *  "55.67;-12.56"), directional ("N55.67 E012.56") or DMS ("55°40'34\"N 12°34'06\"E"). */
export function parseCoords(text) {
  const s = String(text ?? "").trim();
  if (!s) return null;
  // Directional letters
  let dirLat = 1, dirLng = 1;
  const dir = (ch, neg) => (ch === neg ? -1 : 1);
  // DMS: 55°40'34.0"N 12°34'06.0"E
  const dms = /(\d+)\s*°\s*(\d+)?\s*['′]\s*(\d+(?:\.\d+)?)?\s*["″]?\s*([NS])[,\s]*(\d+)\s*°\s*(\d+)?\s*['′]\s*(\d+(?:\.\d+)?)?\s*["″]?\s*([EW])/i.exec(s);
  if (dms) {
    const lat = Number(dms[1]) + Number(dms[2] || 0) / 60 + Number(dms[3] || 0) / 3600;
    const lng = Number(dms[5]) + Number(dms[6] || 0) / 60 + Number(dms[7] || 0) / 3600;
    const la = dms[4].toUpperCase() === "S" ? -lat : lat;
    const lo = dms[8].toUpperCase() === "W" ? -lng : lng;
    if (!validLat(la) || !validLng(lo)) return null;
    return { lat: Math.round(la * 1e6) / 1e6, lng: Math.round(lo * 1e6) / 1e6, label: "" };
  }
  // Directional: N55.67 E012.56 (either order)
  const dm = /([NS])\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*([EW])\s*(-?\d+(?:\.\d+)?)/i.exec(s);
  if (dm) {
    const lat = Number(dm[2]) * dir(dm[1].toUpperCase(), "S");
    const lng = Number(dm[4]) * dir(dm[3].toUpperCase(), "W");
    if (!validLat(lat) || !validLng(lng)) return null;
    return { lat, lng, label: "" };
  }
  const m = /^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/.exec(s);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  if (!validLat(lat) || !validLng(lng)) return null;
  return { lat, lng, label: "" };
  void dirLat; void dirLng;
}

export function formatCoords(p) {
  if (!p) return "";
  return `${round5(p.lat)}, ${round5(p.lng)}`;
}

/** Web-mercator latitude limit and longitude wrap used by OSM tiles. */
export function clampLat(lat) {
  return Math.max(-85.05112878, Math.min(85.05112878, Number(lat) || 0));
}
export function clampLng(lng) {
  const n = Number(lng) || 0;
  return ((((n + 180) % 360) + 360) % 360) - 180;
}

/** Slippy-map tile containing (lat, lng) at zoom z. */
export function tileFor(lat, lng, z) {
  const n = 2 ** z;
  const la = (clampLat(lat) * Math.PI) / 180;
  const x = Math.floor(((clampLng(lng) + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n);
  return { x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)), z };
}

/** Pixel offset of (lat, lng) in the world at zoom z (256px tiles). */
export function worldPixel(lat, lng, z) {
  const scale = 256 * 2 ** z;
  const la = (clampLat(lat) * Math.PI) / 180;
  const x = ((clampLng(lng) + 180) / 360) * scale;
  const y = ((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * scale;
  return { x, y };
}

/** Inverse of worldPixel: lat/lng for a world pixel at zoom z. */
export function latLngFromWorldPixel(x, y, z) {
  const scale = 256 * 2 ** z;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(Math.sinh(n));
  return { lat: clampLat(lat), lng: clampLng(lng) };
}

/** Tiles covering a viewport of `w` x `h` px centered on (lat, lng) at zoom z,
 *  plus the center's offset inside its tile. */
export function tileView(lat, lng, z, w, h) {
  const c = worldPixel(lat, lng, z);
  const t0 = tileFor(lat, lng, z);
  const n = 2 ** z;
  const x0 = Math.floor((c.x - w / 2) / 256), x1 = Math.floor((c.x + w / 2) / 256);
  const y0 = Math.floor((c.y - h / 2) / 256), y1 = Math.floor((c.y + h / 2) / 256);
  const tiles = [];
  for (let ty = Math.max(0, y0); ty <= Math.min(n - 1, y1); ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const wx = ((tx % n) + n) % n;
      tiles.push({ x: wx, y: ty, z, left: tx * 256 - (c.x - w / 2), top: ty * 256 - (c.y - h / 2) });
    }
  }
  return { tiles, center: { x: c.x - (c.x - w / 2), y: c.y - (c.y - h / 2) }, tile: t0 };
}

export function metersPerPixel(lat, z) {
  return (40075016.686 * Math.cos((clampLat(lat) * Math.PI) / 180)) / (256 * 2 ** z);
}

export function tileUrl(x, y, z) {
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}
