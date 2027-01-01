// Slide syntax cheat sheet shown by the preview panel's help (?) button.
// Pure data so the text is testable and stays in sync with slides-model.js
// and the markdown container parser (md-blocks.js / core blocks/markdown.rs).

/** Example markdown used in the help popover: columns of boxes. */
export const SLIDE_SYNTAX_EXAMPLE = [
  "::: columns",
  "::: column",
  "::: box tip Left",
  "Left column",
  ":::",
  ":::",
  "::: column 2",
  "::: box warn Right (2× wide)",
  "Right column",
  ":::",
  ":::",
  ":::",
].join("\n");

/** Help sections: `{ title, items: [{ syntax, text }] }`. */
export const SLIDE_SYNTAX_HELP = [
  {
    title: "Slides and steps",
    items: [
      { syntax: "---", text: "Start a new slide (a line of three or more dashes between content)." },
      { syntax: "+++", text: "Reveal the next step on the same slide." },
    ],
  },
  {
    title: "Boxes — group blocks into one card",
    items: [
      {
        syntax: "::: box\n…\n:::",
        text: "Wrap blocks in one box so they stay together. In the Cards layout every group becomes one card — a list, a run of images, a single block, or one box; wrap blocks in a ::: box to make them one card. Type these lines in the editor and they convert into a real box when you type the closing ::: line (pasting works too), or right-click → Box ▸.",
      },
      {
        syntax: "::: box tip My title\n…\n:::",
        text: "Variant: note (default), tip, warn, success or danger. The remaining words on the line are the title.",
      },
    ],
  },
  {
    title: "Columns — side by side",
    items: [
      {
        syntax: "::: columns\n::: column\nLeft\n:::\n::: column 2\nRight\n:::\n:::",
        text: "Two to four ::: column sections, each closed by :::. A number after column (1–4) is its width weight: ::: column 2 is twice as wide as a normal column. Typed in the editor, the whole block converts when you finish the last ::: line.",
      },
    ],
  },
  {
    title: "Nesting",
    items: [
      {
        syntax: "box in column · column row in box",
        text: "Containers nest freely — put a box in each column for a comparison, or frame a column row in one box.",
      },
    ],
  },
  {
    title: "Without markdown",
    items: [
      {
        syntax: "Box ▸ / Columns ▸",
        text: "Right-click a block (or its ⋮⋮ handle) → Box ▸ to wrap or remove a box, pick a variant or set its title; Columns ▸ adds, removes and moves columns.",
      },
    ],
  },
];
