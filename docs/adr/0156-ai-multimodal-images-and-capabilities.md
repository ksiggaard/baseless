# ADR-0156: AI assistant image attachments and model capability awareness

- **Status:** accepted (capability table and DeepSeek provider amended by ADR-0167)
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0031 (optional AI assistant), ADR-0053 (AI modes), ADR-0095 (feature playbook)

## Context

The assistant was text-only: messages were strings, the system prompt never
said what the configured model could do, and users could not show images to
it. Users want to send images/media (a screenshot, a photo) and have
multimodal models analyse them; when the model cannot see images, the
assistant should say so and ask about the media instead — and either way tell
the user what the actual configured model can do.

## Decision

- **Attachments** (`electron/ai-attachments.js`, pure): user messages can carry
  image attachments `{ name, mime, data }` (base64; image mimes only, max 6,
  max 8 MB each; SVG rejected). The composer has an **Image** button (file
  picker), accepts pasted images and drag-dropped files, and **Page images
  (N)** attaches image blocks from the open page. Pending attachments show as
  chips (removable) and as thumbnails in the chat; they are stored on the user
  message in local chat history (`messages[].attachments`) and sent back with
  that message.
- **Providers**: `toAnthropicMessages` emits `image` blocks with
  `source: { type: "base64", media_type, data }` and `toOpenAiMessages` emits
  `content` parts (`{ type: "text" }` + `{ type: "image_url", image_url: { url:
  "data:<mime>;base64,<data>" } }`) for messages with attachments. The Claude
  CLI is text-only: its prompt notes how many image attachments were omitted
  (never embedding image bytes).
- **Capability table** (`electron/ai-capabilities.js`): `aiModelCapabilities`
  resolves the configured provider/model to `canViewImages`:
  - Anthropic `claude-*` (except legacy `claude-2`/`claude-instant`): yes;
  - OpenAI vision models (`gpt-4o`, `gpt-4.1`, `gpt-4-turbo`, `gpt-4-vision`,
    `gpt-5`, `o1`/`o3`/`o4`): yes; known text-only (`gpt-3.5`, `gpt-4`,
    `o1-mini`): no; other OpenAI names: unknown;
  - DeepSeek `*-vl`/vision and `*-flash` models (including the default
    `deepseek-flash`): yes; `deepseek-v4-pro` and the retired text aliases
    `deepseek-chat`/`deepseek-reasoner`: no; other names: unknown
    (superseded in part by ADR-0167);
  - `claude-cli`: no (text-only stdin); `openai-compatible`: unknown.
  Unknown models still receive images (attempted) and are labelled unknown.
- **Runtime behaviour**: the main `ai:chat` handler passes the capability
  object to `buildSystemPrompt` (a "Model capabilities" section via
  `aiCapabilityPrompt`: "CAN view images" / "CANNOT view images — tell the
  user and ask them to describe what matters" / unknown) and runs
  `prepareMessagesForCapability`: for known text-only models attachments are
  dropped and the user message gets a short note so the assistant knows images
  were attached and tells the user. `aiPrefsInfo` exposes `capabilities`; the
  assistant panel shows a capability line, a text-only warning under the
  composer when images are attached, and Settings → AI shows the model's
  image capability.

## Consequences

- Positive: multimodal models can analyse user images directly; text-only
  models handle images gracefully (tell the user + ask); the user always sees
  what the actual model can do; providers keep their native image part shapes.
- Negative / costs: image attachments store base64 in the local chat history
  (local only, never Git); the capability list needs updating when new models
  appear (unknown names degrade to "unknown").
- Invariants: only image mime types with data are sent; non-vision models never
  receive image parts; the Claude CLI prompt never embeds image bytes.

## Alternatives considered

- **Always send images and rely on provider errors:** rejected — poor UX for
  text-only models and confusing failures.
- **Only pass the current page's images as context automatically:** rejected
  in favour of explicit attachment (button/paste/drop/page images) so tokens
  are spent only when intended.
