import "server-only";

import { frenchHttpError, XingchiError } from "./errors";
import { RICHO_INSTRUCTIONS } from "./prompt";
import { redact } from "../redact";
import {
  assertXingchiUrl,
  buildChatCompletionsBody,
  buildResponsesBody,
  dummyTool,
  joinUrl,
  xingchiHeaders,
} from "./request";
import {
  hasFunctionCall,
  interpretPayload,
  parseModelIds,
  parseSseBlock,
  readOutputItems,
  readOutputText,
  readToolCalls,
  suggestModels,
  type ToolCall,
} from "./sse";
import type { ModelMessage, ProbeReport, ReasoningEffort, StreamEvent } from "./types";

export { RICHO_INSTRUCTIONS };

export type ProbeUpdate =
  | { type: "step"; name: string; ok: boolean; detail: string }
  | { type: "report"; report: ProbeReport };

export type StreamInput = {
  model: string;
  instructions: string;
  messages: ModelMessage[];
  maxOutputTokens: number;
  reasoningEffort: ReasoningEffort;
  temperature: number | null;
  sendTemperature: boolean;
  degraded: boolean;
  headerRequired: boolean;
  signal?: AbortSignal;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function combineSignals(signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", () => controller.abort(), { once: true });
  }
  return controller.signal;
}

function runtimeConfig() {
  const apiKey = process.env.XINGCHI_API_KEY?.trim() ?? "";
  const rawUrl = process.env.XINGCHI_BASE_URL?.trim() || "https://api.xingchiapi.com/v1";
  return {
    apiKey,
    baseUrl: assertXingchiUrl(rawUrl),
    model: process.env.XINGCHI_MODEL?.trim() || "gpt-6.1-sol",
    actor: process.env.XINGCHI_ACTOR_AUTHORIZATION?.trim() || null,
    keyConfigured: apiKey.length > 0,
  };
}

export function publicXingchiConfig() {
  const apiKey = process.env.XINGCHI_API_KEY?.trim() ?? "";
  const rawUrl = process.env.XINGCHI_BASE_URL?.trim() || "https://api.xingchiapi.com/v1";
  let baseUrl = rawUrl;
  let urlError: string | null = null;
  try {
    baseUrl = assertXingchiUrl(rawUrl);
  } catch (error) {
    urlError = error instanceof Error ? error.message : "URL invalide.";
  }
  return {
    keyConfigured: apiKey.length > 0,
    baseUrl,
    urlError,
    model: process.env.XINGCHI_MODEL?.trim() || "gpt-6.1-sol",
    actorConfigured: Boolean(process.env.XINGCHI_ACTOR_AUTHORIZATION?.trim()),
  };
}

async function requestXingchi(
  url: string,
  apiKey: string,
  body: unknown | undefined,
  actor: string | null,
  signal?: AbortSignal,
): Promise<Response> {
  let last: XingchiError | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const timeout = AbortSignal.timeout(45_000);
    const composed = combineSignals(signal ? [signal, timeout] : [timeout]);
    try {
      const response = await fetch(url, {
        method: body === undefined ? "GET" : "POST",
        headers: xingchiHeaders(apiKey, actor),
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: composed,
      });
      if (response.ok || (response.status < 500 && response.status !== 429)) return response;
      await response.arrayBuffer().catch(() => undefined);
      last = new XingchiError(frenchHttpError(response.status, "", [apiKey]), response.status);
    } catch (error) {
      if (signal?.aborted || (error instanceof Error && error.name === "AbortError" && signal?.aborted)) throw error;
      last = new XingchiError("Xingchi est injoignable. Vérifiez XINGCHI_BASE_URL et la connexion.");
    }
    if (attempt < 2) await sleep(400 * 2 ** attempt);
  }
  throw last ?? new XingchiError("La connexion à Xingchi a échoué.");
}

async function readJson(response: Response, apiKey: string, actor: string | null) {
  const raw = await response.text();
  if (!response.ok) {
    throw new XingchiError(frenchHttpError(response.status, raw, [apiKey, actor ?? undefined]), response.status);
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return { output_text: raw.slice(0, 500) };
  }
}

function failureMessage(payload: unknown, apiKey: string, actor: string | null): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const type = typeof record.type === "string" ? record.type : "";
  if (type !== "error" && type !== "response.failed") return null;
  const direct = record.error && typeof record.error === "object" ? (record.error as Record<string, unknown>) : null;
  const response = record.response && typeof record.response === "object" ? (record.response as Record<string, unknown>) : null;
  const nested = response?.error && typeof response.error === "object" ? (response.error as Record<string, unknown>) : null;
  const message = direct?.message ?? nested?.message;
  const text = typeof message === "string" ? message : "Xingchi a interrompu la réponse.";
  return redact(text, [apiKey, actor ?? undefined]).slice(0, 240);
}

async function* readSse(response: Response, apiKey: string, actor: string | null): AsyncGenerator<StreamEvent> {
  if (!response.body) throw new XingchiError("Xingchi n'a pas renvoyé de flux.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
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
      const failure = failureMessage(payload, apiKey, actor);
      if (failure) throw new XingchiError(failure);
      const event = interpretPayload(payload);
      if (event) yield event;
    }
  }
}

export async function completeTurn(input: {
  model: string;
  instructions: string;
  input: unknown[];
  tools: unknown[];
  maxOutputTokens: number;
  reasoningEffort: StreamInput["reasoningEffort"];
  temperature: number | null;
  sendTemperature: boolean;
  headerRequired: boolean;
  signal?: AbortSignal;
}): Promise<{ text: string; calls: ToolCall[]; output: unknown[]; usage: StreamEvent | null }> {
  const config = runtimeConfig();
  if (!config.keyConfigured) {
    throw new XingchiError("Non connecté : ajoutez XINGCHI_API_KEY dans .env.local, puis relancez le serveur.");
  }
  const actor = input.headerRequired ? config.actor : null;
  const body: Record<string, unknown> = {
    model: input.model,
    instructions: input.instructions,
    input: input.input,
    stream: false,
    max_output_tokens: input.maxOutputTokens,
    reasoning: { effort: input.reasoningEffort },
  };
  if (input.tools.length > 0) body.tools = input.tools;
  if (input.sendTemperature && typeof input.temperature === "number") body.temperature = input.temperature;
  const response = await requestXingchi(joinUrl(config.baseUrl, "/responses"), config.apiKey, body, actor, input.signal);
  if (!response.ok) {
    const raw = await response.text();
    throw new XingchiError(frenchHttpError(response.status, raw, [config.apiKey, actor ?? undefined]), response.status);
  }
  const payload = await readJson(response, config.apiKey, actor);
  const usageEvent = interpretPayload({ type: "response.completed", response: payload });
  return {
    text: readOutputText(payload),
    calls: readToolCalls(payload),
    output: readOutputItems(payload),
    usage: usageEvent?.type === "usage" ? usageEvent : null,
  };
}

async function* streamVia(kind: "responses" | "chat", input: StreamInput): AsyncGenerator<StreamEvent> {
  const config = runtimeConfig();
  if (!config.keyConfigured) {
    throw new XingchiError("Non connecté : ajoutez XINGCHI_API_KEY dans .env.local, puis relancez le serveur.");
  }
  const actor = input.headerRequired ? config.actor : null;
  const common = {
    model: input.model,
    instructions: input.instructions,
    messages: input.messages,
    maxOutputTokens: input.maxOutputTokens,
    reasoningEffort: input.reasoningEffort,
    temperature: input.temperature,
    sendTemperature: input.sendTemperature,
    stream: true,
  };
  const body = kind === "responses" ? buildResponsesBody(common) : buildChatCompletionsBody(common);
  const response = await requestXingchi(
    joinUrl(config.baseUrl, kind === "responses" ? "/responses" : "/chat/completions"),
    config.apiKey,
    body,
    actor,
    input.signal,
  );
  if (!response.ok) {
    const raw = await response.text();
    throw new XingchiError(frenchHttpError(response.status, raw, [config.apiKey, actor ?? undefined]), response.status);
  }
  yield* readSse(response, config.apiKey, actor);
}

/** Seul point d'entrée du cerveau. La boucle agent ne doit pas appeler chat/completions directement. */
export async function* streamChat(input: StreamInput): AsyncGenerator<StreamEvent> {
  if (input.degraded) {
    yield { type: "status", text: "Mode dégradé : conversation texte seule, sans outils." };
    yield* streamVia("chat", input);
    return;
  }
  try {
    yield* streamVia("responses", input);
  } catch (error) {
    if (error instanceof XingchiError && error.status === 404) {
      yield { type: "status", text: "L'API Responses est introuvable. Conversation texte seule, sans outils." };
      yield { type: "degraded" };
      yield* streamVia("chat", input);
      return;
    }
    throw error;
  }
}

type Attempt = { ok: boolean; status: number; detail: string; payload: unknown };

async function attempt(
  path: string,
  body: unknown | undefined,
  actor: string | null,
): Promise<Attempt> {
  const config = runtimeConfig();
  try {
    const response = await requestXingchi(joinUrl(config.baseUrl, path), config.apiKey, body, actor);
    if (!response.ok) {
      const raw = await response.text();
      return {
        ok: false,
        status: response.status,
        detail: frenchHttpError(response.status, raw, [config.apiKey, actor ?? undefined]),
        payload: null,
      };
    }
    const payload = await readJson(response, config.apiKey, actor);
    const text = readOutputText(payload).replace(/\s+/g, " ").trim();
    const called = hasFunctionCall(payload);
    return {
      ok: true,
      status: response.status,
      detail: called ? "Réponse reçue, avec un appel d'outil." : text.slice(0, 180) || "Réponse vide.",
      payload,
    };
  } catch (error) {
    if (error instanceof XingchiError) return { ok: false, status: error.status ?? 0, detail: error.message, payload: null };
    throw error;
  }
}

function miniBody(model: string, tools?: unknown[], temperature?: number) {
  return buildResponsesBody({
    model,
    instructions: "Réponds uniquement : ok",
    messages: [{ role: "user", parts: [{ type: "text", text: "Réponds uniquement : ok" }] }],
    maxOutputTokens: 32,
    reasoningEffort: "low",
    temperature: temperature ?? null,
    sendTemperature: typeof temperature === "number",
    tools,
    stream: false,
  });
}

export async function* probeXingchi(): AsyncGenerator<ProbeUpdate> {
  const config = runtimeConfig();
  if (!config.keyConfigured) {
    throw new XingchiError("Non connecté : ajoutez XINGCHI_API_KEY dans .env.local, puis relancez le serveur.");
  }

  const models = await attempt("/models", undefined, null);
  const modelIds = models.ok ? parseModelIds(models.payload) : [];
  yield {
    type: "step",
    name: "Modèles",
    ok: models.ok,
    detail: models.ok ? `${modelIds.length} modèle(s) renvoyé(s) par l'API.` : models.detail,
  };

  let actor: string | null = null;
  let headerRequired = false;
  let headerDetail = config.actor
    ? "Test sans l'en-tête optionnel."
    : "Aucun XINGCHI_ACTOR_AUTHORIZATION : test sans en-tête.";
  let responses = await attempt("/responses", miniBody(config.model), null);
  if (!responses.ok && config.actor) {
    const withHeader = await attempt("/responses", miniBody(config.model), config.actor);
    if (withHeader.ok) {
      responses = withHeader;
      actor = config.actor;
      headerRequired = true;
      headerDetail = "L'appel sans en-tête a échoué. L'en-tête optionnel était nécessaire, il sera conservé.";
    } else {
      headerDetail = "L'appel échoue avec et sans l'en-tête optionnel.";
    }
  } else if (responses.ok) {
    headerDetail = "L'appel minimal a réussi sans l'en-tête. Il n'est pas nécessaire.";
  }
  yield { type: "step", name: "API Responses", ok: responses.ok, detail: responses.ok ? responses.detail : responses.detail };

  let degraded = false;
  if (!responses.ok && responses.status === 404) {
    const chat = await attempt("/chat/completions", buildChatCompletionsBody({
      model: config.model,
      instructions: "Réponds uniquement : ok",
      messages: [{ role: "user", parts: [{ type: "text", text: "Réponds uniquement : ok" }] }],
      maxOutputTokens: 32,
      reasoningEffort: "low",
      sendTemperature: false,
      stream: false,
    }), null);
    degraded = chat.ok;
    yield {
      type: "step",
      name: "Adaptateur",
      ok: chat.ok,
      detail: chat.ok
        ? "Responses est absent. Le texte passe par chat/completions. Les outils ne seront pas branchés sur ce canal."
        : chat.detail,
    };
  }

  let toolShape: ProbeReport["toolShape"] = null;
  let toolDetail = degraded
    ? "Non testé : les outils exigeraient /responses, qui n'est pas disponible."
    : "API Responses indisponible.";
  if (responses.ok) {
    const flat = await attempt("/responses", miniBody(config.model, [dummyTool("flat")]), actor);
    if (flat.ok) {
      toolShape = "flat";
      toolDetail = flat.detail.includes("appel d'outil")
        ? "Schéma d'outil accepté (forme plate). Un appel factice a été reçu et n'a pas été exécuté."
        : "Schéma d'outil accepté (forme plate).";
    } else {
      const nested = await attempt("/responses", miniBody(config.model, [dummyTool("nested")]), actor);
      if (nested.ok) {
        toolShape = "nested";
        toolDetail = "Schéma d'outil accepté (forme imbriquée).";
      } else {
        toolDetail = nested.detail;
      }
    }
  }
  yield { type: "step", name: "Outil factice", ok: toolShape !== null, detail: toolDetail };

  let temperatureAccepted: boolean | null = null;
  let temperatureDetail = "Non testé.";
  if (responses.ok || degraded) {
    const path = responses.ok ? "/responses" : "/chat/completions";
    const body = responses.ok
      ? miniBody(config.model, undefined, 0.2)
      : buildChatCompletionsBody({
          model: config.model,
          instructions: "Réponds uniquement : ok",
          messages: [{ role: "user", parts: [{ type: "text", text: "Réponds uniquement : ok" }] }],
          maxOutputTokens: 32,
          reasoningEffort: "low",
          temperature: 0.2,
          sendTemperature: true,
          stream: false,
        });
    const temperature = await attempt(path, body, actor);
    if (temperature.ok) {
      temperatureAccepted = true;
      temperatureDetail = "Le modèle a accepté temperature pour cet appel.";
    } else if (temperature.status === 400 && /temperature/i.test(temperature.detail)) {
      temperatureAccepted = false;
      temperatureDetail = "Le modèle refuse temperature. Le champ ne sera pas envoyé.";
    } else {
      temperatureDetail = temperature.detail;
    }
  }
  yield {
    type: "step",
    name: "Température",
    ok: temperatureAccepted !== null,
    detail: temperatureDetail,
  };

  let webSearch: ProbeReport["webSearch"] = "non_teste";
  let imageGeneration: ProbeReport["imageGeneration"] = "non_teste";
  let nativeDetail = "Non testé.";
  if (responses.ok) {
    const web = await attempt("/responses", miniBody(config.model, [{ type: "web_search" }]), actor);
    webSearch = web.ok ? "schema_accepte" : web.status === 400 ? "schema_refuse" : "echec";
    const image = await attempt("/responses", miniBody(config.model, [{ type: "image_generation" }]), actor);
    imageGeneration = image.ok ? "schema_accepte" : image.status === 400 ? "schema_refuse" : "echec";
    nativeDetail =
      "Schéma seulement : l'outil n'a pas été exécuté, pour ne pas consommer de quota. « Accepté » veut dire que l'API n'a pas rejeté le type.";
  } else {
    nativeDetail = "Non testé : l'API Responses ne répond pas.";
  }
  yield { type: "step", name: "Outils natifs", ok: responses.ok, detail: nativeDetail };

  const report: ProbeReport = {
    ranAt: new Date().toISOString(),
    baseUrl: config.baseUrl,
    configuredModel: config.model,
    modelFound: modelIds.includes(config.model),
    modelIds: modelIds.slice(0, 500),
    modelCount: modelIds.length,
    suggestions: suggestModels(modelIds, config.model),
    responsesOk: responses.ok,
    responsesDetail: responses.ok ? responses.detail : responses.detail,
    degraded,
    toolShape,
    toolDetail,
    temperatureAccepted,
    temperatureDetail,
    headerRequired,
    headerDetail,
    webSearch,
    imageGeneration,
    nativeDetail,
  };
  yield { type: "report", report };
}
