// Entry for the bundled Mermaid renderer (built with `npm run build:mermaid`
// into mermaid.bundle.js — the renderer lazy-loads that ESM bundle so pages
// without diagrams pay no startup cost).
import mermaid from "mermaid";

export default mermaid;
