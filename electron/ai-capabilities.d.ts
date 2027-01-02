export interface AiModelCapabilities {
  provider: string;
  providerLabel: string;
  model: string;
  canViewImages: boolean | "unknown";
  known: boolean;
  source: "model" | "user";
  short: string;
  summary: string;
}
/** Accept partial capability objects (e.g. prompt/test fixtures). */
export type AiModelCapabilitiesInput = Partial<AiModelCapabilities> & { canViewImages?: boolean | "unknown" };
export declare function aiModelCapabilities(prefs: any): AiModelCapabilities;
export declare function aiCanAttemptImages(caps: AiModelCapabilitiesInput | null | undefined): boolean;
export declare function aiCapabilityPrompt(caps: AiModelCapabilitiesInput | null | undefined): string;
export declare function prepareMessagesForCapability(messages: any[], caps: AiModelCapabilitiesInput | null | undefined): { messages: any[]; omittedImages: number };
