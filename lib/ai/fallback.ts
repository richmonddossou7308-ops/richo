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
 * Cerveau de secours, entièrement en arrière-plan.
 * Client générique compatible OpenAI (Chat Completions + outils + streaming) :
 * le fournisseur se change par variables d'environnement, sans toucher au code.
 * Valeurs par défaut : palier gratuit Gemini (clé créée dans Google AI Studio).
 * Aucun nom de fournisseur ni de modèle ne sort jamais dans l'interface.
 */

const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
const DEFAULT_MODEL = "gemini-3.1-flash-lite";

export type FallbackConfig = { apiKey: string; baseUrl: string; model: string };

export function fallbackConfig(): FallbackConfig | null {
  const apiKey = process.env.RICHO_FALLBACK_API_KEY?.trim() ?? "";
  if (!apiKey) return null;
  let baseUrl: string;
  try {
    baseUrl = assertXingchiUrl(process.env.RICHO_FALLBACK_BASE_URL?.trim() || DEFAULT_BASE_URL);
  } catch {
    return null;
  }
  return {
    apiKey,
    baseUrl,
    model: process.env.RICHO_FALLBACK_MODEL?.trim() || DEFAULT_MODEL,
  };
}

export function fallbackConfigured(): boolean {
  return fallbackConfig() !== null;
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
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify(body),
        signal: composed,
      });
      if (response.ok) return response;
      const raw = await response.text().catch(() => "");
      // Diagnostic serveur uniquement, jamais dans l'interface, clé jamais journalisée.
      console.error(`[secours] HTTP ${response.status}: ${raw.replaceAll(config.apiKey, "[masqué]").slice(0, 300)}`);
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

/** Un tour complet avec outils, via le secours. Même contrat que le cerveau principal. */
export async function completeTurnFallback(input: {
  instructions: string;
  input: unknown[];
  tools: unknown[];
  maxOutputTokens: number;
  temperature: number | null;
  sendTemperature: boolean;
  signal?: AbortSignal;
}): Promise<FallbackTurn> {
  const config = fallbackConfig();
  if (!config) throw new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
  const tools = toChatTools(input.tools);
  const body: Record<string, unknown> = {
    model: config.model,
    messages: transcriptToChatMessages(input.instructions, input.input),
    stream: false,
    max_tokens: input.maxOutputTokens,
  };
  if (tools.length > 0) {
    body.tools = tools;
    body.tool_choice = "auto";
  }
  if (input.sendTemperature && typeof input.temperature === "number") body.temperature = input.temperature;
  const response = await requestFallback(config, body, input.signal);
  const payload = (await response.json().catch(() => null)) as unknown;
  return parseChatTurn(payload);
}

/** Réponse en flux via le secours (texte seul, comme le mode simple). */
export async function* streamFallback(input: {
  instructions: string;
  messages: ModelMessage[];
  maxOutputTokens: number;
  temperature: number | null;
  sendTemperature: boolean;
  signal?: AbortSignal;
}): AsyncGenerator<StreamEvent> {
  const config = fallbackConfig();
  if (!config) throw new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
  const body: Record<string, unknown> = {
    model: config.model,
    messages: messagesToChat(input.instructions, input.messages),
    stream: true,
    max_tokens: input.maxOutputTokens,
  };
  if (input.sendTemperature && typeof input.temperature === "number") body.temperature = input.temperature;
  const response = await requestFallback(config, body, input.signal);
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
    console.error(`[secours] flux texte: ${assembled.calls.length} appel(s) d'outil inattendu(s), non exécuté(s).`);
  }
}

/** Vérifie en arrière-plan que le secours répond. Aucun détail ne sort. */
export async function probeFallback(): Promise<boolean> {
  const config = fallbackConfig();
  if (!config) return false;
  try {
    const response = await requestFallback(config, {
      model: config.model,
      messages: [{ role: "user", content: "Réponds uniquement : ok" }],
      stream: false,
      max_tokens: 16,
    });
    const payload = (await response.json().catch(() => null)) as unknown;
    return parseChatTurn(payload).text.trim().length > 0;
  } catch {
    return false;
  }
}
