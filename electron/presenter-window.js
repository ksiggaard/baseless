// Pure placement helper for the presenter/second-screen window. Picks another
// display when one exists (filling its work area); otherwise centers a
// floating presenter window on the current display.

export function choosePresenterPlacement({ displays = [], currentDisplayId = null } = {}) {
  const list = (Array.isArray(displays) ? displays : []).filter((d) => {
    if (!d || typeof d !== "object") return false;
    const a = d.workArea || d.bounds;
    return a && Number.isFinite(Number(a.width)) && Number.isFinite(Number(a.height)) && Number(a.width) > 0 && Number(a.height) > 0;
  });
  const normId = (id) => (id == null ? null : String(id));
  const currentId = normId(currentDisplayId) ?? (list[0] ? normId(list[0].id) : null);
  const current = list.find((d) => normId(d.id) === currentId) || list[0] || null;
  const other = list.find((d) => normId(d.id) !== currentId) || null;
  if (other) {
    const a = other.workArea || other.bounds;
    return {
      secondScreen: true,
      displayId: other.id,
      bounds: { x: Math.round(a.x), y: Math.round(a.y), width: Math.round(a.width), height: Math.round(a.height) },
      alwaysOnTop: false,
    };
  }
  const area = current && (current.workArea || current.bounds)
    ? (current.workArea || current.bounds)
    : { x: 0, y: 0, width: 1280, height: 800 };
  const width = Math.max(320, Math.min(Math.round(area.width), Math.min(920, Math.max(640, Math.round(area.width * 0.62)))));
  const height = Math.max(240, Math.min(Math.round(area.height), Math.min(720, Math.max(480, Math.round(area.height * 0.72)))));
  return {
    secondScreen: false,
    displayId: current ? current.id : null,
    bounds: {
      x: Math.round(area.x + Math.max(0, (area.width - width) / 2)),
      y: Math.round(area.y + Math.max(0, (area.height - height) / 2)),
      width, height,
    },
    alwaysOnTop: true,
  };
}
