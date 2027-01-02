# ADR-0167: DeepSeek `deepseek-flash` default model and vision capability

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0031 (optional AI assistant), ADR-0156 (AI multimodal images and capabilities)

## Context

ADR-0156 mapped the DeepSeek provider to the `deepseek-chat` default and
treated every DeepSeek model except `*-vl`/`*vision*` names as text-only.
DeepSeek has since retired `deepseek-chat`/`deepseek-reasoner` (2026-07-24)
and serves the V4.1 generation under `deepseek-flash` (DeepSeek-V4.1-Flash,
native vision input) and `deepseek-v4-pro` (text-only). The old default and
the text-only rule made the assistant drop image attachments and show
"This model cannot view images" even when the configured model could see them.

## Decision

- **Default model**: the DeepSeek provider's `defaultModel` is `deepseek-flash`
  (`electron/ai-prefs.js` and the renderer's provider list). A blank model
  field resolves to `deepseek-flash`; a user-entered model is sent as typed.
- **User override** (`imageSupport` pref: `"auto"` | `"yes"` | `"no"`, default
  `"auto"`; Settings → AI → **Can this model view images?**): `"yes"`/`"no"`
  overrides the capability table for any provider (`source: "user"`, summary
  notes "you set this"), `"auto"` uses the table (`source: "model"`). The
  Claude CLI stays text-only (its prompt never carries image bytes). The same
  override drives the system prompt and attachment handling. When images are
  sent to a model that actually rejects them, the provider's error is shown to
  the user as-is (e.g. "DeepSeek error: …"), and the user can set image
  support to No or switch models.
- **No capability warnings in the assistant panel**: the panel's capability
  line and the composer's "This model cannot view images" note were removed —
  they cost vertical space and duplicated what the Settings → AI status line
  and the model's own reply already say. The Image / Page images buttons are
  compact icon buttons in the composer's bottom actions row (they collapse to
  icons on narrow panels).
- **Capability table** (`electron/ai-capabilities.js`, amends ADR-0156):
  - DeepSeek blank/default, `*flash*`, `*vl*`, `*vision*`: can view images;
  - `deepseek-v4-pro`, `deepseek-chat`, `deepseek-reasoner`: cannot view images;
  - any other DeepSeek model name: unknown (images are attempted, labelled
    "image support unknown", as for OpenAI-compatible endpoints).

## Consequences

- Positive: DeepSeek users can attach and send images with the default model;
  the UI, system prompt and message preparation agree with the provider.
- Negative / costs: the capability list is a static table and must be updated
  when DeepSeek changes model names again (unknown names degrade to "unknown"
  rather than being blocked).
- Invariants: blank DeepSeek model → `deepseek-flash`; text-only classification
  only for the listed models; unknown DeepSeek names keep attachments.

## Alternatives considered

- **Keep `deepseek-chat` and rely on DeepSeek aliasing it:** rejected — the
  name is retired and misrepresents the configured model.
- **Treat all DeepSeek models as vision-capable:** rejected — `deepseek-v4-pro`
  rejects images with a 400 error; unknown names stay "unknown".
