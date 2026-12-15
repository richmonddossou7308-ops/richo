import "server-only";

import { frenchHttpError, XingchiError } from "./errors";
import { assertXingchiUrl, joinUrl } from "./request";
import { parseSseBlock } from "./sse";
import {
  assembleStreamedToolCalls,
  messagesToChat,
  parseChatTurn,
  toChatTools,
  transcriptToChatMessages,
  type FallbackTurn,
} from "./fallback-format";

export { assembleStreamedToolCalls, parseChatTurn, sanitizeSchema, toChatTools, transcriptToChatMessages } from "./fallback-format";
import type { ModelMessage, StreamEvent } from "./types";

/**
 * Cerveaux de secours en chaîne, entièrement en arrière-plan :
 * principal → secours 1 (RICHO_FALLBACK_*) → secours 2 (RICHO_FALLBACK2_*).
 * Client générique compatible OpenAI (Chat Completions + outils + streaming) :
 * les fournisseurs se changent par variables d'environnement, sans toucher au code.
 * Défauts : secours 1 = palier gratuit Gemini (clé Google AI Studio),
 * secours 2 = OpenRouter, modèle gratuit avec outils vérifié au catalogue
 * officiel le 15 déc. 2026 (z-ai/glm-5.3:free, prix 0, tools supportés).
 * Un maillon ne prend le relais que si le précédent échoue avant tout
 * texte affiché. Aucun nom de fournisseur ni de modèle dans l'interface.
 */

const SLOTS = [
  {
    prefix: "RICHO_FALLBACK",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-3.1-flash-lite",
  },
  {
    prefix: "RICHO_FALLBACK2",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "z-ai/glm-5.3:free",
  },
] as const;

export type FallbackConfig = { apiKey: string; baseUrl: string; model: string; slot: number };

function slotConfig(slot: (typeof SLOTS)[number], index: number): FallbackConfig | null {
  const apiKey = process.env[`${slot.prefix}_API_KEY`]?.trim() ?? "";
  if (!apiKey) return null;
  let baseUrl: string;
  try {
    baseUrl = assertXingchiUrl(process.env[`${slot.prefix}_BASE_URL`]?.trim() || slot.defaultBaseUrl);
  } catch {
    return null;
  }
  return {
    apiKey,
    baseUrl,
    model: process.env[`${slot.prefix}_MODEL`]?.trim() || slot.defaultModel,
    slot: index + 1,
  };
}

/** Maillons configurés, dans l'ordre de la chaîne. */
export function fallbackConfigs(): FallbackConfig[] {
  return SLOTS.map(slotConfig).filter((config): config is FallbackConfig => config !== null);
}

export function fallbackConfig(): FallbackConfig | null {
  return fallbackConfigs()[0] ?? null;
}

export function fallbackConfigured(): boolean {
  return fallbackConfigs().length > 0;
}

function isOpenRouter(config: FallbackConfig): boolean {
  try {
    return new URL(config.baseUrl).hostname === "openrouter.ai";
  } catch {
    return false;
  }
}

/** La signature Gemini ne se réémet que vers l'endpoint qui l'exige. */
function wantsExtraContent(config: FallbackConfig): boolean {
  try {
    return new URL(config.baseUrl).hostname.endsWith("googleapis.com");
  } catch {
    return false;
  }
}

function fallbackHeaders(config: FallbackConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.apiKey}`,
  };
  if (isOpenRouter(config)) {
    // En-têtes d'attribution optionnels recommandés par OpenRouter.
    headers["HTTP-Referer"] = "https://richo-one.vercel.app";
    headers["X-Title"] = "Richo";
  }
  return headers;
}

/** Réglages propres à un maillon, ajoutés au corps en arrière-plan. */
function tuneBody(config: FallbackConfig, body: Record<string, unknown>): Record<string, unknown> {
  if (isOpenRouter(config)) {
    // Raisonnement court et jamais affiché : évite qu'il consomme toute
    // la réponse sur les modèles gratuits à raisonnement obligatoire.
    body.reasoning = { effort: "low", exclude: true };
  }
  return body;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

async function requestFallback(
  config: FallbackConfig,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Response> {
  let last: XingchiError | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const timeout = AbortSignal.timeout(60_000);
    const composed = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      const response = await fetch(joinUrl(config.baseUrl, "/chat/completions"), {
        method: "POST",
        headers: fallbackHeaders(config),
        body: JSON.stringify(body),
        signal: composed,
      });
      if (response.ok) return response;
      const raw = await response.text().catch(() => "");
      // Diagnostic serveur uniquement, jamais dans l'interface, clé jamais journalisée.
      console.error(`[secours${config.slot}] HTTP ${response.status}: ${raw.replaceAll(config.apiKey, "[masqué]").slice(0, 300)}`);
      last = new XingchiError(frenchHttpError(response.status, raw, [config.apiKey]), response.status);
      if (response.status < 500) throw last; // 4xx (quota, clé…) : pas de réessai aveugle
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error instanceof XingchiError && (error.status ?? 0) < 500 && error.status) throw error;
      last = error instanceof XingchiError ? error : new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 600));
  }
  throw last ?? new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
}

type TurnInput = {
  instructions: string;
  input: unknown[];
  tools: unknown[];
  maxOutputTokens: number;
  temperature: number | null;
  sendTemperature: boolean;
  signal?: AbortSignal;
};

async function completeTurnWith(config: FallbackConfig, input: TurnInput): Promise<FallbackTurn> {
  const tools = toChatTools(input.tools);
  const body: Record<string, unknown> = {
    model: config.model,
    messages: transcriptToChatMessages(input.instructions, input.input, {
      includeExtraContent: wantsExtraContent(config),
    }),
    stream: false,
    max_tokens: input.maxOutputTokens,
  };
  if (tools.length > 0) {
    body.tools = tools;
    body.tool_choice = "auto";
  }
  if (input.sendTemperature && typeof input.temperature === "number") body.temperature = input.temperature;
  const response = await requestFallback(config, tuneBody(config, body), input.signal);
  const payload = (await response.json().catch(() => null)) as unknown;
  // OpenRouter peut renvoyer HTTP 200 avec une erreur dans le corps.
  const record = asRecord(payload);
  const embedded = record ? asRecord(record.error) : null;
  if (embedded) {
    const status = typeof embedded.code === "number" ? embedded.code : 502;
    console.error(`[secours${config.slot}] erreur embarquée HTTP ${status}`);
    throw new XingchiError(frenchHttpError(status, "", [config.apiKey]), status);
  }
  return parseChatTurn(payload);
}

/**
 * Un tour complet avec outils, via la chaîne de secours.
 * Même contrat que le cerveau principal : chaque maillon n'est essayé
 * que si le précédent a échoué, et le premier qui répond gagne.
 */
export async function completeTurnFallback(input: TurnInput): Promise<FallbackTurn> {
  const configs = fallbackConfigs();
  if (configs.length === 0) throw new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
  let last: unknown = null;
  for (const config of configs) {
    try {
      return await completeTurnWith(config, input);
    } catch (error) {
      if (input.signal?.aborted) throw error;
      last = error;
    }
  }
  throw last instanceof Error ? last : new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
}

type StreamInputFallback = {
  instructions: string;
  messages: ModelMessage[];
  maxOutputTokens: number;
  temperature: number | null;
  sendTemperature: boolean;
  signal?: AbortSignal;
};

async function* streamWith(config: FallbackConfig, input: StreamInputFallback): AsyncGenerator<StreamEvent> {
  const body: Record<string, unknown> = {
    model: config.model,
    messages: messagesToChat(input.instructions, input.messages),
    stream: true,
    max_tokens: input.maxOutputTokens,
  };
  if (input.sendTemperature && typeof input.temperature === "number") body.temperature = input.temperature;
  const response = await requestFallback(config, tuneBody(config, body), input.signal);
  if (!response.body) throw new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  // Flux texte seul (aucun outil déclaré) : on capture quand même les
  // éventuels deltas d'appels d'outils, signature comprise, pour ne
  // jamais la perdre si ce flux devient un jour un flux à outils.
  const toolDeltas: unknown[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\n\n/);
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const frame = parseSseBlock(block);
      if (!frame || frame.data === "[DONE]") continue;
      let payload: unknown;
      try {
        payload = JSON.parse(frame.data);
      } catch {
        continue;
      }
      const record = asRecord(payload);
      const embedded = record ? asRecord(record.error) : null;
      if (embedded) {
        const status = typeof embedded.code === "number" ? embedded.code : 502;
        throw new XingchiError(frenchHttpError(status, "", [config.apiKey]), status);
      }
      const choices = record && Array.isArray(record.choices) ? record.choices : [];
      const choice = asRecord(choices[0]);
      const delta = choice ? asRecord(choice.delta) : null;
      if (delta && Array.isArray(delta.tool_calls)) toolDeltas.push(delta);
      if (delta && typeof delta.content === "string" && delta.content) {
        yield { type: "text", delta: delta.content };
      }
      const turn = parseChatTurn({ choices: [], usage: record?.usage });
      if (turn.usage) yield turn.usage;
    }
  }
  const assembled = assembleStreamedToolCalls(toolDeltas);
  if (assembled.calls.length > 0) {
    // Diagnostic serveur uniquement, jamais la signature ni le contenu.
    console.error(`[secours${config.slot}] flux texte: ${assembled.calls.length} appel(s) d'outil inattendu(s), non exécuté(s).`);
  }
}

/**
 * Réponse en flux via la chaîne de secours (texte seul, mode simple).
 * Bascule au maillon suivant seulement si aucun texte n'a été affiché.
 */
export async function* streamFallback(input: StreamInputFallback): AsyncGenerator<StreamEvent> {
  const configs = fallbackConfigs();
  if (configs.length === 0) throw new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
  let last: unknown = null;
  for (const config of configs) {
    let sentText = false;
    try {
      for await (const event of streamWith(config, input)) {
        if (event.type === "text") sentText = true;
        yield event;
      }
      return;
    } catch (error) {
      if (sentText || input.signal?.aborted) throw error;
      last = error;
    }
  }
  throw last instanceof Error ? last : new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
}

/** Vérifie en arrière-plan qu'au moins un maillon répond. Aucun détail ne sort. */
export async function probeFallback(): Promise<boolean> {
  for (const config of fallbackConfigs()) {
    try {
      const response = await requestFallback(config, tuneBody(config, {
        model: config.model,
        messages: [{ role: "user", content: "Réponds uniquement : ok" }],
        stream: false,
        max_tokens: 16,
      }));
      const payload = (await response.json().catch(() => null)) as unknown;
      if (parseChatTurn(payload).text.trim().length > 0) return true;
    } catch {
      // Maillon suivant.
    }
  }
  return false;
}
