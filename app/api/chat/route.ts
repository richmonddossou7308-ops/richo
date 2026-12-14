import { toPublicError, XingchiError } from "@/lib/ai/errors";
import { publicXingchiConfig } from "@/lib/ai/xingchi";
import { runAgent } from "@/lib/agent/run";
import type { FeedEvent } from "@/lib/agent/events";
import { toModelMessages } from "@/lib/ai/context";
import { assertEffort } from "@/lib/ai/request";
import type { ProbeReport, TokenUsage } from "@/lib/ai/types";
import { addMessage, getConversation, getProbe, getSettings, lastMessageRole, listMessages, saveProbe } from "@/lib/db/repo";
import { logServerError } from "@/lib/log";
import { rateLimit } from "@/lib/rate-limit";
import { apiUser } from "@/lib/session";
import { z } from "zod";

export const runtime = "nodejs";
export const maxDuration = 120;

const schema = z.object({ conversationId: z.string().uuid() });

function degradedReport(baseUrl: string, model: string): ProbeReport {
  return {
    ranAt: new Date().toISOString(),
    baseUrl,
    configuredModel: model,
    modelFound: false,
    modelIds: [],
    modelCount: 0,
    suggestions: [],
    responsesOk: false,
    responsesDetail: "L'API Responses a répondu 404 pendant une conversation.",
    degraded: true,
    toolShape: null,
    toolDetail: "Les outils ne sont pas branchés : chat/completions ne les porte pas pour ce modèle.",
    temperatureAccepted: null,
    temperatureDetail: "Non testé pendant cette bascule.",
    headerRequired: false,
    headerDetail: "Non testé pendant cette bascule.",
    webSearch: "non_teste",
    imageGeneration: "non_teste",
    nativeDetail: "Lancez Tester dans Réglages pour une sonde complète.",
  };
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return Response.json({ error: "Connexion requise." }, { status: 401 });
  if (!rateLimit(`chat:${user.id}`, 30, 60_000)) {
    return Response.json({ error: "Trop de messages. Patientez une minute." }, { status: 429 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Conversation introuvable." }, { status: 400 });

  const conversation = await getConversation(user.id, parsed.data.conversationId).catch(() => null);
  if (!conversation) return Response.json({ error: "Conversation introuvable." }, { status: 404 });
  const role = await lastMessageRole(conversation.id);
  if (role !== "user") return Response.json({ error: "Aucun nouveau message à traiter." }, { status: 409 });

  const history = await listMessages(conversation.id);
  const settings = await getSettings(user.id);
  const probe = await getProbe();
  const config = publicXingchiConfig();
  if (!config.keyConfigured) {
    return Response.json(
      { error: "Non connecté : ajoutez XINGCHI_API_KEY dans .env.local, puis relancez le serveur." },
      { status: 503 },
    );
  }
  if (config.urlError) return Response.json({ error: config.urlError }, { status: 503 });

  const model = settings.model || config.model;
  let effort: ReturnType<typeof assertEffort> = "medium";
  try {
    effort = assertEffort(settings.reasoningEffort || "medium");
  } catch (error) {
    if (!(error instanceof XingchiError)) throw error;
  }
  const temperature = settings.temperature === null ? null : Number(settings.temperature);
  const sendTemperature = probe?.temperatureAccepted === true && temperature !== null && Number.isFinite(temperature);
  const messages = await toModelMessages(user.id, history);
  const upstream = new AbortController();
  request.signal.addEventListener("abort", () => upstream.abort());

  const encoder = new TextEncoder();
  let assistant = "";
  let usage: TokenUsage | null = null;
  let saved = false;

  const persist = async () => {
    if (saved || !assistant.trim()) return;
    saved = true;
    await addMessage({ conversationId: conversation.id, role: "assistant", content: assistant, usage });
  };

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: FeedEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      try {
        send({ type: "status", text: "Richo écrit…" });
        for await (const event of runAgent({
          userId: user.id,
          model,
          effort,
          temperature: Number.isFinite(temperature) ? temperature : null,
          sendTemperature,
          headerRequired: probe?.headerRequired === true,
          degraded: probe?.degraded === true,
          toolShape: probe?.toolShape ?? "flat",
          messages,
          signal: upstream.signal,
          maxSteps: Math.min(50, Math.max(1, Number(process.env.AGENT_MAX_STEPS ?? 50) || 50)),
        })) {
          if (upstream.signal.aborted) break;
          if (event.type === "degraded") {
            if (!probe) await saveProbe(degradedReport(config.baseUrl, config.model));
            continue;
          }
          if (event.type === "text") assistant += event.delta;
          if (event.type === "usage") usage = event.usage;
          send(event);
        }
        await persist();
        if (!upstream.signal.aborted) send({ type: "done" });
      } catch (error) {
        if (!upstream.signal.aborted) {
          logServerError("chat", error);
          await persist();
          send({ type: "error", message: toPublicError(error) });
          send({ type: "done" });
        } else {
          await persist();
        }
      } finally {
        try {
          controller.close();
        } catch {
          /* Le flux est déjà fermé. */
        }
      }
    },
    cancel() {
      upstream.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
