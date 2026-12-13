export const REASONING_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};

export type TextPart = { type: "text"; text: string };
export type ImagePart = { type: "image"; dataUrl: string };
export type ContentPart = TextPart | ImagePart;

export type ModelMessage = {
  role: "user" | "assistant";
  parts: ContentPart[];
};

export type NativeToolStatus = "non_teste" | "schema_accepte" | "schema_refuse" | "echec";

export type ProbeReport = {
  ranAt: string;
  baseUrl: string;
  configuredModel: string;
  modelFound: boolean;
  modelIds: string[];
  modelCount: number;
  suggestions: string[];
  responsesOk: boolean;
  responsesDetail: string;
  degraded: boolean;
  toolShape: "flat" | "nested" | null;
  toolDetail: string;
  temperatureAccepted: boolean | null;
  temperatureDetail: string;
  headerRequired: boolean;
  headerDetail: string;
  webSearch: NativeToolStatus;
  imageGeneration: NativeToolStatus;
  nativeDetail: string;
};

export type StreamEvent =
  | { type: "status"; text: string }
  | { type: "text"; delta: string }
  | { type: "usage"; usage: TokenUsage }
  | { type: "degraded" };

export type ChatWireEvent =
  | { type: "status"; text: string }
  | { type: "text"; delta: string }
  | { type: "usage"; usage: TokenUsage }
  | { type: "error"; message: string }
  | { type: "done" };

export type AttachmentMeta = {
  id: string;
  name: string;
  mime: string;
  size: number;
};

export type StoredAttachment = AttachmentMeta & {
  extractedText?: string | null;
};

export type ChatMessageView = {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments: AttachmentMeta[];
  usage: TokenUsage | null;
  createdAt: string;
};
