// AI model capability detection (pure): can the configured model see attached
// images/media? Used to build the system prompt ("tell the user about the
// capabilities of the model"), to warn in the assistant UI and to decide
// whether image parts are sent to the provider. Models not covered by the
// known lists (e.g. an OpenAI-compatible endpoint) report `known: false` and
// images are attempted.
import { aiProvider, effectiveAiModel, normalizeAiPrefs } from "./ai-prefs.js";

/** Known vision-capable OpenAI model ids/prefixes (OpenAI's multimodal models). */
const OPENAI_VISION_PATTERNS = [
  /^gpt-4o\b/i,
  /^chatgpt-4o\b/i,
  /^gpt-4\.1\b/i,
  /^gpt-4-turbo\b/i,
  /^gpt-4-vision/i,
  /^gpt-5\b/i,
  /^o[134]\b/i,
  /^o[134]-/i,
  /^gpt-image/i,
];

/** Known text-only OpenAI models (everything else OpenAI is assumed unknown). */
const OPENAI_TEXT_ONLY_PATTERNS = [
  /^gpt-3\.5/i,
  /^gpt-4($|-0)/i, // gpt-4, gpt-4-0613 etc. (gpt-4o / gpt-4-turbo matched above)
  /^o1-mini/i,
];

function isOpenAiVision(model) {
  const m = String(model || "").trim();
  if (!m) return true; // the provider default (gpt-4.1-mini) is multimodal
  if (OPENAI_VISION_PATTERNS.some((re) => re.test(m))) return true;
  if (OPENAI_TEXT_ONLY_PATTERNS.some((re) => re.test(m))) return false;
  return null; // unknown OpenAI-compatible style model name
}

/**
 * DeepSeek capability (as of the V4.1 generation): the default `deepseek-flash`
 * accepts images natively, while `deepseek-v4-pro` does not; legacy
 * `deepseek-chat`/`deepseek-reasoner` (retired text aliases) do not; `*-vl`/
 * `*vision*` models do. Other DeepSeek names are unknown (images attempted).
 */
function isDeepSeekVision(model) {
  const m = String(model || "").trim();
  if (!m) return true; // the default model is deepseek-flash, which is multimodal
  if (/v4-pro\b/i.test(m)) return false;
  if (/^deepseek-(chat|reasoner)$/i.test(m)) return false;
  if (/vl|vision/i.test(m)) return true;
  if (/flash/i.test(m)) return true;
  return null;
}

/**
 * Resolve the image-viewing capability of the configured AI model.
 * Returns `{ provider, model, canViewImages: boolean | "unknown", known,
 * summary, short }`:
 * - `canViewImages: true` — images can be attached and seen by the model;
 * - `false` — the model cannot see images (the assistant tells the user and
 *   asks about the media instead);
 * - `"unknown"` — an endpoint/model not in the known table; images are sent
 *   and the user is told the capability is unknown.
 * `known` is false only for the unknown case.
 *
 * `prefs.imageSupport` lets the user override the table: `"yes"`/`"no"` forces
 * the answer (`source: "user"`), `"auto"` (or blank) uses the built-in table
 * (`source: "model"`). The Claude CLI is always text-only — it never carries
 * image bytes. When images are sent and the model turns out not to accept
 * them, the provider error is reported to the user (callProvider); the user
 * can then set image support to No or pick a vision model.
 */
export function aiModelCapabilities(prefs) {
  const p = normalizeAiPrefs(prefs);
  const provider = p.provider;
  const model = effectiveAiModel(p);
  const def = aiProvider(provider);
  const label = def?.label || provider;
  const base = { provider, providerLabel: label, model };
  let canViewImages = false;
  if (provider === "claude-cli") {
    // The CLI receives a single text prompt (stdin); it cannot carry images.
    canViewImages = false;
  } else if (provider === "anthropic") {
    // Claude 3 and newer models accept images; old claude-2 / claude-instant do not.
    canViewImages = !/^claude-(2|instant)\b/i.test(String(model || ""));
  } else if (provider === "openai") {
    const vision = isOpenAiVision(model);
    canViewImages = vision === null ? "unknown" : vision;
  } else if (provider === "deepseek") {
    const vision = isDeepSeekVision(model);
    canViewImages = vision === null ? "unknown" : vision;
  } else {
    canViewImages = "unknown";
  }
  let source = "model";
  if (provider !== "claude-cli" && (p.imageSupport === "yes" || p.imageSupport === "no")) {
    canViewImages = p.imageSupport === "yes";
    source = "user";
  }
  const known = canViewImages !== "unknown";
  const short = canViewImages === true
    ? "Can view images"
    : canViewImages === false ? "Cannot view images" : "Image support unknown";
  const suffix = source === "user" ? " (you set this in Settings → AI)" : "";
  const summary = canViewImages === true
    ? `${label} ${model || "(default model)"}: can view images (attachments are analysed by the model)${suffix}.`
    : canViewImages === false
      ? (provider === "claude-cli"
        ? `Claude CLI can only receive text, so it cannot view attached images.`
        : `${label} ${model || "(default model)"}: cannot view images — the assistant will tell you and ask you to describe the media${suffix}.`)
      : `${label} ${model || "(model)"} is not in the known model list; images are sent, but whether the model can see them is unknown.`;
  return { ...base, canViewImages, known, source, short, summary };
}

/** True when images should be sent to the provider (vision or unknown). */
export function aiCanAttemptImages(caps) {
  return !!caps && caps.canViewImages !== false;
}

/** Prompt lines telling the assistant about the model's media capabilities. */
export function aiCapabilityPrompt(caps) {
  if (!caps) return "";
  const modelLabel = `${caps.provider === "claude-cli" ? "Claude CLI" : caps.providerLabel || caps.provider}${caps.model ? ` (${caps.model})` : ""}`;
  const lines = [`Current model: ${modelLabel}.`];
  if (caps.canViewImages === true) {
    lines.push("Capability: this model CAN view images. Users can attach images (and media) to a message or attach the current page's images; they are sent to you as image content and you can analyse them directly.");
  } else if (caps.canViewImages === false) {
    lines.push("Capability: this model CANNOT view images or other media. It only receives text. When the user attaches an image or media, or asks about an image in the workspace, tell them plainly that this model cannot see images and ask them to describe what matters (or suggest switching to a vision-capable model in Settings → AI). You can still use media file paths, alt text and the surrounding page text in your work, and you can still create pages that reference media files.");
  } else {
    lines.push("Capability: whether this model can view images is unknown. Image attachments are sent; if the user asks about an image and you cannot see it, say so and ask them to describe it.");
  }
  return lines.join("\n");
}

/**
 * Prepare provider messages for the model's image capability. When the model
 * cannot view images (known text-only), image attachments are dropped and the
 * user message gets a short note so the assistant knows images were attached
 * and can ask the user about them (the capability prompt explains this too).
 * Unknown/vision models keep their attachments.
 */
export function prepareMessagesForCapability(messages, caps) {
  const list = (Array.isArray(messages) ? messages : []).filter((m) => m && typeof m === "object" && typeof m.role === "string");
  if (!caps || caps.canViewImages !== false) return { messages: list, omittedImages: 0 };
  let omitted = 0;
  const out = list.map((m) => {
    const atts = Array.isArray(m.attachments) ? m.attachments : [];
    if (m.role !== "user" || !atts.length) return m;
    omitted += atts.length;
    const note = `[${atts.length} image attachment${atts.length === 1 ? "" : "s"} omitted — this model cannot view images. Tell the user that, and ask them to describe what matters if you need it.]`;
    const content = String(m.content ?? "");
    return { ...m, content: content ? `${content}\n\n${note}` : note, attachments: [] };
  });
  return { messages: out, omittedImages: omitted };
}
