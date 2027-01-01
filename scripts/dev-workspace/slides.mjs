// Slides showcase: every slide layout, transitions, backgrounds, notes,
// step breaks and in-slide columns.
import { SLIDE_LAYOUT_INFO, SLIDE_TRANSITIONS } from "../../electron/renderer/slides-model.js";
import { makePng } from "./assets.mjs";

function slideSettings(obj) {
  return "```slide\n" + JSON.stringify(obj, null, 2) + "\n```";
}

/** Content blocks for one slide, chosen so each layout makes sense. */
function slideContent(layout, ctx) {
  const { panorama, portrait, medium, sunset } = ctx;
  switch (layout) {
    case "title":
      return ["# Baseless Dev", "", "A generated showcase workspace"];
    case "section":
      return ["## Section one", "", "What this deck demonstrates"];
    case "content":
      return ["## Content layout", "", "- First point", "- Second point", "- Third point", "", "A paragraph of supporting copy."];
    case "media":
      return ["## Media layout", "", `![Panorama](${panorama}){width=480}`, "", "Caption for the media slide."];
    case "split":
      return ["## Text + media", "", "- Left side text", "- Another line", "", `![Portrait](${portrait}){width=200}`];
    case "media-left":
      return [`![Medium](${medium}){width=320}`, "", "## Media + text", "", "Text sits on the right."];
    case "sidebar-left":
      return ["## Sidebar left", "", "Main content beside a narrow sidebar.", "", "### Notes", "", "- Sidebar item", "- Another"];
    case "sidebar-right":
      return ["### Notes", "", "- Sidebar item", "- Another", "", "## Sidebar right", "", "Main content with a sidebar on the right."];
    case "columns-2":
      return ["## Two columns", "", "::: columns", "::: column", "Left column text.", ":::", "::: column", "Right column text.", ":::", ":::"];
    case "columns-3":
      return ["## Three columns", "", "::: columns", "::: column", "One", ":::", "::: column", "Two", ":::", "::: column", "Three", ":::", ":::"];
    case "columns-4":
      return ["## Four columns", "", "::: columns", "::: column", "A", ":::", "::: column", "B", ":::", "::: column", "C", ":::", "::: column", "D", ":::", ":::"];
    case "comparison":
      return ["## Comparison", "", "::: columns", "::: column", "### Before", "", "- slow", "- manual", ":::", "::: column", "### After", "", "- fast", "- automatic", ":::", ":::"];
    case "cards":
      return ["## Cards layout", "", "- First card", "- Second card", "- Third card", "- Fourth card"];
    case "image-grid":
      return [`![One](${medium}){width=200}`, "", `![Two](${panorama}){width=200}`, "", `![Three](${portrait}){width=200}`, "", `![Four](${sunset}){width=200}`];
    case "full-image":
      return [`![Full image](${panorama}){fill=container}`];
    case "quote":
      return ["> “The best way to predict the future is to invent it.”", "", "— Alan Kay"];
    case "statement":
      return ["# Simplicity is the ultimate sophistication"];
    case "center":
      return ["## Centered slide", "", "Content centered vertically and horizontally."];
    case "cover":
      return ["# Cover slide", "", "With a background image and gradient"];
    default:
      return ["## Auto layout", "", "Auto picks a layout from the content.", "", "- point one", "- point two"];
  }
}

export function addSlides(b) {
  const panorama = b.addAsset(makePng(480, 270, 21, [[40, 62, 110], [250, 176, 110]]), "png");
  const portrait = b.addAsset(makePng(240, 320, 22, [[92, 60, 120], [240, 200, 160]]), "png");
  const medium = b.addAsset(makePng(320, 200, 23, [[40, 110, 120], [220, 240, 170]]), "png");
  const sunset = b.addAsset(makePng(320, 200, 24, [[120, 50, 80], [250, 190, 120]]), "png");
  const ctx = { panorama, portrait, medium, sunset };
  const layouts = SLIDE_LAYOUT_INFO.map((l) => l.id); // includes "auto" first
  const blocks = [
    "## Baseless Slides — every layout",
    "",
    "This deck has one slide per layout, then steps, transitions and backgrounds.",
    "",
  ];
  layouts.forEach((layout, i) => {
    const content = slideContent(layout, ctx);
    // The explicit layout goes in a slide settings block at the end of the
    // slide; the "auto" slide deliberately omits it so auto layout applies.
    const settings = layout === "auto" ? {} : { layout };
    if (i > 0) settings.transition = SLIDE_TRANSITIONS[(i - 1) % SLIDE_TRANSITIONS.length];
    blocks.push("---", "", ...content, "", slideSettings(settings), "");
  });
  // Extra slides: step breaks, notes, background and a section with a full-bleed image.
  blocks.push(
    "---", "",
    "## Step breaks reveal content", "",
    "- First point", "", "+++", "", "- Second point (after step 1)", "", "+++", "", "- Third point (after step 2)", "",
    slideSettings({ notes: "Press arrow right to advance each step. **Speaker notes** support markdown.", transition: "zoom" }),
    "",
    "---", "",
    "## Background image, gradient and notes", "",
    "A slide with a background image, dark gradient and a dim.", "",
    slideSettings({
      background: panorama,
      backgroundFit: "cover",
      backgroundPosition: "center",
      backgroundDim: 35,
      backgroundGradient: "dark",
      backgroundGradientStrength: 70,
      align: "center",
      notes: "## Speaker notes\n\n- Point one\n- Point two\n\nUse the presenter view to read these.",
      transition: "fade",
    }),
    "",
    "---", "",
    "## Linking to a quiz", "",
    "A slide can launch a linked quiz page during a presentation:", "",
    "[[DOC-DEV-QUIZ]]",
    "",
    slideSettings({ layout: "content" }),
    "",
  );

  b.addPage({
    id: "DOC-DEV-SLIDES",
    title: "Slides — every layout",
    section: "SEC-DEV-PLAY",
    order: 1,
    icon: "material:slideshow",
    icon_color: "blue",
    page_type: "slides",
    slide_theme: "duskberth",
    slide_transition: "slide",
    cover: "gradient:ocean",
    cover_pos: 50,
    summary: `Every slide layout (${layouts.length}), transitions, backgrounds, notes, steps and a linked quiz.`,
    tags: ["dev", "slides"],
    body: blocks.join("\n") + "\n",
  });
}
