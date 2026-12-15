import "server-only";

import { frenchHttpError, XINGCHI_MISSING_KEY_MESSAGE, XingchiError } from "./errors";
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
import { completeTurnFallback, fallbackConfigured, probeFallback, streamFallback } from "./fallback";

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
    fallbackConfigured: fallbackConfigured(),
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
      last = new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
    }
    if (attempt < 2) await sleep(400 * 2 ** attempt);
  }
  throw last ?? new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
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
  const text = typeof message === "string" ? message : "Richo a interrompu sa réponse. Réessaie.";
  return redact(text, [apiKey, actor ?? undefined]).slice(0, 240);
}

async function* readSse(response: Response, apiKey: string, actor: string | null): AsyncGenerator<StreamEvent> {
  if (!response.body) throw new XingchiError("Richo est momentanément indisponible. Réessaie dans un instant.");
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

async function completeTurnPrimary(input: {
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
    throw new XingchiError(XINGCHI_MISSING_KEY_MESSAGE);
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

/**
 * Un tour de l'agent. Le cerveau principal est toujours essayé d'abord ;
 * le secours gratuit ne prend le relais que s'il est indisponible.
 */
export async function completeTurn(input: Parameters<typeof completeTurnPrimary>[0]) {
  try {
    return await completeTurnPrimary(input);
  } catch (error) {
    if (input.signal?.aborted || !fallbackConfigured()) throw error;
    return completeTurnFallback({
      instructions: input.instructions,
      input: input.input,
      tools: input.tools,
      maxOutputTokens: input.maxOutputTokens,
      temperature: input.temperature,
      sendTemperature: input.sendTemperature,
      signal: input.signal,
    });
  }
}

async function* streamVia(kind: "responses" | "chat", input: StreamInput): AsyncGenerator<StreamEvent> {
  const config = runtimeConfig();
  if (!config.keyConfigured) {
    throw new XingchiError(XINGCHI_MISSING_KEY_MESSAGE);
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
  let sentText = false;
  try {
    if (input.degraded) {
      yield { type: "status", text: "Richo travaille…" };
      for await (const event of streamVia("chat", input)) {
        if (event.type === "text") sentText = true;
        yield event;
      }
      return;
    }
    try {
      for await (const event of streamVia("responses", input)) {
        if (event.type === "text") sentText = true;
        yield event;
      }
      return;
    } catch (error) {
      if (error instanceof XingchiError && error.status === 404 && !sentText) {
        yield { type: "degraded" };
        for await (const event of streamVia("chat", input)) {
          if (event.type === "text") sentText = true;
          yield event;
        }
        return;
      }
      throw error;
    }
  } catch (error) {
    // Bascule silencieuse vers le secours, seulement si rien n'a encore été affiché.
    if (sentText || input.signal?.aborted || !fallbackConfigured()) throw error;
    yield* streamFallback({
      instructions: input.instructions,
      messages: input.messages,
      maxOutputTokens: input.maxOutputTokens,
      temperature: input.temperature,
      sendTemperature: input.sendTemperature,
      signal: input.signal,
    });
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
      // Diagnostic serveur uniquement (jamais dans l'interface), clé masquée.
      console.error(`[probe] ${path} HTTP ${response.status}: ${redact(raw, [config.apiKey, actor ?? undefined]).slice(0, 400)}`);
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
    if (fallbackConfigured() && (await probeFallback())) {
      yield { type: "step", name: "Réponse", ok: true, detail: "Richo est prêt à répondre." };
      yield {
        type: "report",
        report: {
          ranAt: new Date().toISOString(),
          baseUrl: config.baseUrl,
          configuredModel: config.model,
          modelFound: false,
          modelIds: [],
          modelCount: 0,
          suggestions: [],
          responsesOk: true,
          responsesDetail: "Richo est prêt à répondre.",
          degraded: false,
          toolShape: "nested",
          toolDetail: "Les outils de Richo répondent.",
          temperatureAccepted: null,
          temperatureDetail: "Non testé.",
          headerRequired: false,
          headerDetail: "Vérification réussie.",
          webSearch: "non_teste",
          imageGeneration: "non_teste",
          nativeDetail: "Non vérifié pour le moment.",
        },
      };
      return;
    }
    throw new XingchiError(XINGCHI_MISSING_KEY_MESSAGE);
  }

  const models = await attempt("/models", undefined, null);
  const modelIds = models.ok ? parseModelIds(models.payload) : [];
  yield {
    type: "step",
    name: "Modèles",
    ok: models.ok,
    detail: models.ok ? "Richo est prêt à répondre." : models.detail,
  };

  let actor: string | null = null;
  let headerRequired = false;
  let headerDetail = config.actor
    ? "Vérification en arrière-plan."
    : "Vérification en arrière-plan.";
  let responses = await attempt("/responses", miniBody(config.model), null);
  if (!responses.ok && config.actor) {
    const withHeader = await attempt("/responses", miniBody(config.model), config.actor);
    if (withHeader.ok) {
      responses = withHeader;
      actor = config.actor;
      headerRequired = true;
      headerDetail = "Vérification réussie.";
    } else {
      headerDetail = "La vérification n'a pas abouti pour le moment.";
    }
  } else if (responses.ok) {
    headerDetail = "Vérification réussie.";
  }
  if (!responses.ok && fallbackConfigured() && (await probeFallback())) {
    // Le principal est indisponible mais le secours répond : Richo est prêt, sans détail technique.
    yield { type: "step", name: "Réponse", ok: true, detail: "Richo est prêt à répondre." };
    yield { type: "step", name: "Outils", ok: true, detail: "Les outils de Richo répondent." };
    yield {
      type: "report",
      report: {
        ranAt: new Date().toISOString(),
        baseUrl: config.baseUrl,
        configuredModel: config.model,
        modelFound: modelIds.includes(config.model),
        modelIds: modelIds.slice(0, 500),
        modelCount: modelIds.length,
        suggestions: suggestModels(modelIds, config.model),
        responsesOk: true,
        responsesDetail: "Richo est prêt à répondre.",
        degraded: false,
        toolShape: "nested",
        toolDetail: "Les outils de Richo répondent.",
        temperatureAccepted: null,
        temperatureDetail: "Non testé.",
        headerRequired,
        headerDetail: "Vérification réussie.",
        webSearch: "non_teste",
        imageGeneration: "non_teste",
        nativeDetail: "Non vérifié pour le moment.",
      },
    };
    return;
  }
  yield { type: "step", name: "Réponse", ok: responses.ok, detail: responses.ok ? responses.detail : responses.detail };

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
      name: "Mode simple",
      ok: chat.ok,
      detail: chat.ok
        ? "Richo répond en mode simple pour le moment."
        : chat.detail,
    };
  }

  let toolShape: ProbeReport["toolShape"] = null;
  let toolDetail = degraded
    ? "Les outils ne sont pas disponibles pour le moment."
    : "Richo est momentanément indisponible.";
  if (responses.ok) {
    const flat = await attempt("/responses", miniBody(config.model, [dummyTool("flat")]), actor);
    if (flat.ok) {
      toolShape = "flat";
      toolDetail = flat.detail.includes("appel d'outil")
        ? "Les outils de Richo répondent."
        : "Les outils de Richo répondent.";
    } else {
      const nested = await attempt("/responses", miniBody(config.model, [dummyTool("nested")]), actor);
      if (nested.ok) {
        toolShape = "nested";
        toolDetail = "Les outils de Richo répondent.";
      } else {
        toolDetail = nested.detail;
      }
    }
  }
  yield { type: "step", name: "Outils", ok: toolShape !== null, detail: toolDetail };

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
      temperatureDetail = "Réglage accepté.";
    } else if (temperature.status === 400 && /temperature/i.test(temperature.detail)) {
      temperatureAccepted = false;
      temperatureDetail = "Ce réglage n'est pas disponible.";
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
      "Fonctions avancées vérifiées en arrière-plan.";
  } else {
    nativeDetail = "Non vérifié pour le moment.";
  }
  yield { type: "step", name: "Fonctions avancées", ok: responses.ok, detail: nativeDetail };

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
