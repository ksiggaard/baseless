// Pure horizontal-scroll affordance helper: given a scroll container (or an
// object with scrollLeft/clientWidth/scrollWidth), report which sides still
// hide content so the view can show subtle left/right fades and arrows.

const EDGE = 1;

export function scrollAffordanceState(scroller) {
  if (!scroller) return { left: false, right: false };
  const scrollLeft = Math.max(0, Number(scroller.scrollLeft) || 0);
  const clientWidth = Math.max(0, Number(scroller.clientWidth) || 0);
  const scrollWidth = Math.max(0, Number(scroller.scrollWidth) || 0);
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  if (maxScroll <= EDGE) return { left: false, right: false };
  return { left: scrollLeft > EDGE, right: scrollLeft < maxScroll - EDGE };
}
