// Entry for the bundled KaTeX renderer (built with `npm run build:math` into
// math.bundle.js — the renderer lazy-loads it, and uses MathML output so no
// external font files or stylesheet are needed).
import katex from "katex";

export default katex;
