// Speaker notes are stored as Markdown so presenters can use headings,
// emphasis, inline code, links and bullet/numbered lists. Rendering reuses the
// safe, dependency-free assistant-markdown renderer.
import { renderAiMarkdown } from "./ai-markdown.js";

export function renderSpeakerNotes(markdown) {
  const src = String(markdown ?? "").replace(/\r\n?/g, "\n").trim();
  if (!src) return "";
  return renderAiMarkdown(src);
}
