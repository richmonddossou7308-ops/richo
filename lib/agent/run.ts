import "server-only";

import { instructionsFor } from "@/lib/ai/prompt";
import { streamChat, completeTurn } from "@/lib/ai/xingchi";
import type { ModelMessage, ReasoningEffort } from "@/lib/ai/types";
import { allowAction, enabledSkillDocs, skillCount } from "@/lib/domain/data";
import { importLocalSkills } from "@/lib/skills/import";
import { rankSkills } from "@/lib/skills/parse";
import { needsApproval, runTool, toolLabel, toolSchemas } from "@/lib/tools/catalog";
import { waitForDecision } from "./approval";
import type { FeedEvent, PlanStep } from "./events";

export async function* runAgent(input: {
  userId: string;
  model: string;
  effort: ReasoningEffort;
  temperature: number | null;
  sendTemperature: boolean;
  headerRequired: boolean;
  degraded: boolean;
  toolShape: "flat" | "nested" | null;
  messages: ModelMessage[];
  signal: AbortSignal;
  maxSteps: number;
}): AsyncGenerator<FeedEvent> {
  const skillNote = await skillNoteFor(input.userId, lastUserText(input.messages));
  const instructions = instructionsFor({ degraded: input.degraded, skills: skillNote.text });
  if (skillNote.names.length > 0) yield { type: "skills", names: skillNote.names };
  if (input.degraded) {
    yield { type: "status", text: "Mode dégradé : conversation texte seule, sans outils." };
    yield* streamChat({
      model: input.model,
      instructions,
      messages: input.messages,
      maxOutputTokens: 4096,
      reasoningEffort: input.effort,
      temperature: input.temperature,
      sendTemperature: input.sendTemperature,
      degraded: true,
      headerRequired: input.headerRequired,
      signal: input.signal,
    });
    return;
  }

  let transcript: unknown[] = input.messages.map((message) => ({
    role: message.role,
    content: message.parts.map((part) =>
      part.type === "text"
        ? { type: message.role === "assistant" ? "output_text" : "input_text", text: part.text }
        : { type: "input_image", image_url: part.dataUrl },
    ),
  }));
  const tools = toolSchemas(input.toolShape);
  const plan: PlanStep[] = [];

  for (let step = 0; step < input.maxSteps; step += 1) {
    if (input.signal.aborted) {
      yield { type: "status", text: "Arrêté." };
      return;
    }
    let turn;
    try {
      turn = await completeTurn({
        model: input.model,
        instructions,
        input: transcript,
        tools,
        maxOutputTokens: 4096,
        reasoningEffort: input.effort,
        temperature: input.temperature,
        sendTemperature: input.sendTemperature,
        headerRequired: input.headerRequired,
        signal: input.signal,
      });
    } catch (error) {
      const status = error instanceof Error && "status" in error ? Number((error as { status?: number }).status) : 0;
      if (step === 0 && status === 400) {
        yield { type: "status", text: "L'API a refusé les outils. Réponse en texte seul." };
        yield* streamChat({
          model: input.model,
          instructions,
          messages: input.messages,
          maxOutputTokens: 4096,
          reasoningEffort: input.effort,
          temperature: input.temperature,
          sendTemperature: input.sendTemperature,
          degraded: true,
          headerRequired: input.headerRequired,
          signal: input.signal,
        });
        return;
      }
      throw error;
    }
    if (turn.usage) yield turn.usage;
    if (turn.text.trim()) yield { type: "text", delta: turn.text };
    if (turn.calls.length === 0) return;

    const outputs: unknown[] = [];
    for (const call of turn.calls) {
      const args = parseArgs(call.arguments);
      if (call.name === "update_plan" && Array.isArray(args.steps)) {
        plan.splice(0, plan.length, ...args.steps.filter((item): item is string => typeof item === "string").map((title, index) => ({
          id: String(index),
          title,
          state: "pending" as const,
        })));
        yield { type: "plan", steps: plan };
      }
      if (await needsApproval(input.userId, call.name)) {
        const id = crypto.randomUUID();
        yield { type: "approval", id, title: toolLabel(call.name), detail: JSON.stringify(args).slice(0, 500) };
        yield { type: "activity", id, title: toolLabel(call.name), detail: "En attente de ton accord.", state: "wait" };
        const decision = await waitForDecision(id, input.signal);
        if (decision === "deny" || decision === "timeout") {
          outputs.push({ type: "function_call_output", call_id: call.callId, output: "Action non approuvée." });
          continue;
        }
        if (decision === "always") await allowAction(input.userId, call.name);
      }
      const activityId = call.callId || crypto.randomUUID();
      yield { type: "activity", id: activityId, title: toolLabel(call.name), detail: "En cours", state: "active" };
      const result = await runTool(input.userId, call.name, args);
      const failed = result.startsWith("Non connecté") || result.startsWith("Adresse") || result.startsWith("Outil");
      yield { type: "activity", id: activityId, title: toolLabel(call.name), detail: result.slice(0, 500), state: failed ? "failed" : "done" };
      if (plan[0] && plan.some((item) => item.state === "pending")) {
        const current = plan.find((item) => item.state === "pending");
        if (current) current.state = failed ? "failed" : "done";
        yield { type: "plan", steps: [...plan] };
      }
      outputs.push({ type: "function_call_output", call_id: call.callId, output: result.slice(0, 12_000) });
    }
    transcript = [...transcript, ...turn.output, ...outputs];
  }
  yield { type: "status", text: "Nombre maximum d'étapes atteint." };
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const value = JSON.parse(raw) as unknown;
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function lastUserText(messages: ModelMessage[]) {
  const message = [...messages].reverse().find((item) => item.role === "user");
  return message?.parts.filter((part) => part.type === "text").map((part) => (part.type === "text" ? part.text : "")).join(" ") ?? "";
}

async function skillNoteFor(userId: string, query: string) {
  if ((await skillCount(userId)) === 0) await importLocalSkills(userId);
  const docs = await enabledSkillDocs(userId);
  const ranked = rankSkills(query, docs).slice(0, 6);
  if (ranked.length === 0) return { names: [] as string[], text: "" };
  const names = ranked.map((item) => item.skill.name);
  return { names, text: `Skills retenues : ${names.join(", ")}.` };
}
