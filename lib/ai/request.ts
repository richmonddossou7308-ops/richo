import { XingchiError } from "./errors";
import { REASONING_EFFORTS, type ContentPart, type ModelMessage, type ReasoningEffort } from "./types";

export function assertEffort(value: string): ReasoningEffort {
  if ((REASONING_EFFORTS as readonly string[]).includes(value)) return value as ReasoningEffort;
  throw new XingchiError("Niveau de raisonnement invalide. Valeurs acceptées : low, medium, high, xhigh, max.");
}

export function assertXingchiUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new XingchiError("XINGCHI_BASE_URL n'est pas une URL valide.");
  }
  if (url.username || url.password) {
    throw new XingchiError("XINGCHI_BASE_URL ne doit pas contenir d'identifiants.");
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !local) {
    throw new XingchiError("XINGCHI_BASE_URL doit utiliser HTTPS.");
  }
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

export function joinUrl(base: string, pathname: string): string {
  const url = new URL(base);
  const prefix = url.pathname.replace(/\/$/, "");
  const suffix = pathname.startsWith("/") ? pathname : `/${pathname}`;
  url.pathname = `${prefix}${suffix}`.replace(/\/{2,}/g, "/");
  url.search = "";
  url.hash = "";
  return url.toString();
}

export function xingchiHeaders(apiKey: string, actorAuthorization?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  if (actorAuthorization) headers["x-openai-actor-authorization"] = actorAuthorization;
  return headers;
}

function responseParts(parts: ContentPart[], role: ModelMessage["role"]) {
  if (role === "assistant") {
    const text = parts
      .filter((part): part is Extract<ContentPart, { type: "text" }> => part.type === "text")
      .map((part) => part.text)
      .join("\n");
    return [{ type: "output_text", text }];
  }
  return parts.map((part) =>
    part.type === "text"
      ? { type: "input_text", text: part.text }
      : { type: "input_image", image_url: part.dataUrl },
  );
}

function chatParts(parts: ContentPart[]) {
  return parts.map((part) =>
    part.type === "text"
      ? { type: "text", text: part.text }
      : { type: "image_url", image_url: { url: part.dataUrl } },
  );
}

export function dummyTool(shape: "flat" | "nested") {
  const parameters = {
    type: "object",
    properties: { ping: { type: "string", description: "ignoré" } },
    additionalProperties: false,
  };
  if (shape === "nested") {
    return {
      type: "function",
      function: {
        name: "richo_sonde",
        description: "Outil factice de sonde. Ne pas l'appeler.",
        parameters,
      },
    };
  }
  return {
    type: "function",
    name: "richo_sonde",
    description: "Outil factice de sonde. Ne pas l'appeler.",
    parameters,
  };
}

type BodyInput = {
  model: string;
  instructions: string;
  messages: ModelMessage[];
  maxOutputTokens: number;
  reasoningEffort: ReasoningEffort;
  temperature?: number | null;
  sendTemperature: boolean;
  tools?: unknown[];
  stream: boolean;
};

export function buildResponsesBody(input: BodyInput): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: input.model,
    instructions: input.instructions,
    input: input.messages.map((message) => ({
      role: message.role,
      content: responseParts(message.parts, message.role),
    })),
    stream: input.stream,
    max_output_tokens: input.maxOutputTokens,
    reasoning: { effort: input.reasoningEffort },
  };
  if (input.sendTemperature && typeof input.temperature === "number") body.temperature = input.temperature;
  if (input.tools && input.tools.length > 0) body.tools = input.tools;
  return body;
}

export function buildChatCompletionsBody(input: BodyInput): Record<string, unknown> {
  if (input.tools && input.tools.length > 0) {
    throw new XingchiError(
      "Mode dégradé : Xingchi n'expose pas /responses. Les outils ne sont pas envoyés à chat/completions pour ce modèle.",
    );
  }
  const body: Record<string, unknown> = {
    model: input.model,
    messages: [
      { role: "system", content: input.instructions },
      ...input.messages.map((message) => ({
        role: message.role,
        content: message.parts.every((part) => part.type === "text")
          ? message.parts.map((part) => (part.type === "text" ? part.text : "")).join("\n")
          : chatParts(message.parts),
      })),
    ],
    stream: input.stream,
    max_completion_tokens: input.maxOutputTokens,
    reasoning_effort: input.reasoningEffort,
  };
  if (input.sendTemperature && typeof input.temperature === "number") body.temperature = input.temperature;
  return body;
}
