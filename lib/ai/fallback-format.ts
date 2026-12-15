import type { ToolCall } from "./sse";
import type { ModelMessage, StreamEvent } from "./types";

/** Conversions pures du cerveau de secours (testables, aucun secret ici). */

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

/** Schéma d'outil nettoyé pour les endpoints stricts (retire additionalProperties etc.). */
export function sanitizeSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeSchema);
  const record = asRecord(value);
  if (!record) return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(record)) {
    if (key === "additionalProperties" || key === "$schema" || key === "strict") continue;
    out[key] = sanitizeSchema(item);
  }
  return out;
}

/** Outils au format Chat Completions (imbriqué), outils natifs écartés. */
export function toChatTools(tools: unknown[]): unknown[] {
  const out: unknown[] = [];
  for (const tool of tools) {
    const record = asRecord(tool);
    if (!record || record.type !== "function") continue;
    const nested = asRecord(record.function);
    const name = typeof record.name === "string" ? record.name : typeof nested?.name === "string" ? nested.name : "";
    if (!name) continue;
    const description =
      typeof record.description === "string" ? record.description : typeof nested?.description === "string" ? nested.description : "";
    const parameters = record.parameters ?? nested?.parameters ?? { type: "object", properties: {} };
    out.push({
      type: "function",
      function: { name, description, parameters: sanitizeSchema(parameters) },
    });
  }
  return out;
}

/**
 * Signature de raisonnement Gemini 3 (endpoint OpenAI-compatible) :
 * elle arrive sur l'appel d'outil, en frère de `function`, dans
 * `extra_content.google.thought_signature`, et doit être réémise telle
 * quelle sur le même appel rejoué avec les résultats d'outils, sinon
 * HTTP 400 « Function call is missing a thought_signature ».
 * On conserve l'objet `extra_content` entier, opaque, jamais affiché.
 */
export function extraContentOf(call: Record<string, unknown> | null): Record<string, unknown> | null {
  const extra = call ? asRecord(call.extra_content) : null;
  const google = extra ? asRecord(extra.google) : null;
  const signature = google?.thought_signature;
  if (!extra || typeof signature !== "string" || !signature) return null;
  return JSON.parse(JSON.stringify(extra)) as Record<string, unknown>;
}

/** Même extraction depuis un item de transcription interne. */
function transcriptExtraContent(record: Record<string, unknown>): Record<string, unknown> | null {
  const direct = extraContentOf(record);
  if (direct) return direct;
  const signature = record.thought_signature;
  if (typeof signature === "string" && signature) {
    return { google: { thought_signature: signature } };
  }
  return null;
}

/** Convertit la transcription interne (format Responses) en messages Chat Completions. */
export function transcriptToChatMessages(
  instructions: string,
  transcript: unknown[],
  options?: { includeExtraContent?: boolean },
): unknown[] {
  const messages: unknown[] = [{ role: "system", content: instructions }];
  for (let index = 0; index < transcript.length; index += 1) {
    const record = asRecord(transcript[index]);
    if (!record) continue;
    if (record.type === "function_call" || record.type === "tool_call") {
      // Appels consécutifs = un seul tour assistant (appels parallèles) :
      // un seul message assistant, signature sur l'appel qui la portait.
      const toolCalls: unknown[] = [];
      let cursor = index;
      while (cursor < transcript.length) {
        const item = asRecord(transcript[cursor]);
        if (!item || (item.type !== "function_call" && item.type !== "tool_call")) break;
        const name = typeof item.name === "string" ? item.name : "";
        if (name) {
          const callId = typeof item.call_id === "string" ? item.call_id : typeof item.id === "string" ? item.id : name;
          const args = typeof item.arguments === "string" ? item.arguments : JSON.stringify(item.arguments ?? {});
          const toolCall: Record<string, unknown> = { id: callId, type: "function", function: { name, arguments: args } };
          // Signature réémise telle quelle vers le fournisseur qui l'exige ;
          // retirée seulement quand un autre maillon de la chaîne prend le
          // relais, car elle ne lui est pas destinée.
          const extra = options?.includeExtraContent === false ? null : transcriptExtraContent(item);
          if (extra) toolCall.extra_content = extra;
          toolCalls.push(toolCall);
        }
        cursor += 1;
      }
      index = cursor - 1;
      if (toolCalls.length > 0) messages.push({ role: "assistant", content: null, tool_calls: toolCalls });
      continue;
    }
    if (record.type === "function_call_output") {
      messages.push({
        role: "tool",
        tool_call_id: typeof record.call_id === "string" ? record.call_id : "",
        content: typeof record.output === "string" ? record.output : JSON.stringify(record.output ?? ""),
      });
      continue;
    }
    const role = record.role === "assistant" ? "assistant" : record.role === "system" ? "system" : "user";
    const content = record.content;
    if (typeof content === "string") {
      messages.push({ role, content });
      continue;
    }
    if (!Array.isArray(content)) continue;
    const parts: unknown[] = [];
    for (const part of content) {
      const piece = asRecord(part);
      if (!piece) continue;
      if (typeof piece.text === "string") parts.push({ type: "text", text: piece.text });
      else if (piece.type === "input_image" && typeof piece.image_url === "string") {
        parts.push({ type: "image_url", image_url: { url: piece.image_url } });
      }
    }
    if (parts.length === 0) continue;
    const onlyText = parts.every((part) => asRecord(part)?.type === "text");
    messages.push({
      role,
      content: onlyText ? parts.map((part) => String(asRecord(part)?.text ?? "")).join("\n") : parts,
    });
  }
  return messages;
}

export function messagesToChat(instructions: string, messages: ModelMessage[]): unknown[] {
  const out: unknown[] = [{ role: "system", content: instructions }];
  for (const message of messages) {
    const parts = message.parts.map((part) =>
      part.type === "text" ? { type: "text", text: part.text } : { type: "image_url", image_url: { url: part.dataUrl } },
    );
    const onlyText = parts.every((part) => part.type === "text");
    out.push({
      role: message.role,
      content: onlyText ? message.parts.map((part) => (part.type === "text" ? part.text : "")).join("\n") : parts,
    });
  }
  return out;
}

export type FallbackTurn = {
  text: string;
  calls: ToolCall[];
  output: unknown[];
  usage: StreamEvent | null;
};

type AssembledCall = { callId: string; name: string; arguments: string; extraContent: Record<string, unknown> | null };

function toTurnParts(assembled: AssembledCall[]): { calls: ToolCall[]; output: unknown[] } {
  const calls: ToolCall[] = [];
  const output: unknown[] = [];
  for (const call of assembled) {
    if (!call.name) continue;
    const callId = call.callId || `call_${calls.length + 1}`;
    // La signature reste dans la transcription interne (output), jamais
    // dans `calls`, qui alimente l'activité visible.
    calls.push({ callId, name: call.name, arguments: call.arguments });
    const item: Record<string, unknown> = { type: "function_call", call_id: callId, name: call.name, arguments: call.arguments };
    if (call.extraContent) item.extra_content = call.extraContent;
    output.push(item);
  }
  return { calls, output };
}

/**
 * Assemble les appels d'outils d'un flux Chat Completions : les deltas
 * arrivent par `index`, les arguments par fragments, et la signature
 * Gemini peut n'apparaître que sur un delta de continuation, parfois
 * sans id ni nom. On la capture dès qu'elle passe, par index.
 */
export function assembleStreamedToolCalls(deltas: unknown[]): { calls: ToolCall[]; output: unknown[] } {
  const byIndex = new Map<number, AssembledCall>();
  const order: number[] = [];
  let fallbackIndex = 0;
  for (const rawDelta of deltas) {
    const delta = asRecord(rawDelta);
    const rawCalls = delta && Array.isArray(delta.tool_calls) ? delta.tool_calls : [];
    for (const raw of rawCalls) {
      const call = asRecord(raw);
      if (!call) continue;
      const index = typeof call.index === "number" ? call.index : fallbackIndex;
      fallbackIndex = Math.max(fallbackIndex, index + 1);
      let assembled = byIndex.get(index);
      if (!assembled) {
        assembled = { callId: "", name: "", arguments: "", extraContent: null };
        byIndex.set(index, assembled);
        order.push(index);
      }
      if (typeof call.id === "string" && call.id) assembled.callId = call.id;
      const fn = asRecord(call.function);
      if (typeof fn?.name === "string" && fn.name) assembled.name = fn.name;
      if (typeof fn?.arguments === "string") assembled.arguments += fn.arguments;
      const extra = extraContentOf(call);
      if (extra) assembled.extraContent = extra;
    }
  }
  return toTurnParts(order.map((index) => byIndex.get(index) as AssembledCall));
}

/** Traduit une réponse Chat Completions en tour interne (texte + appels d'outils). */
export function parseChatTurn(payload: unknown): FallbackTurn {
  const record = asRecord(payload);
  const choices = record && Array.isArray(record.choices) ? record.choices : [];
  const choice = asRecord(choices[0]);
  const message = choice ? asRecord(choice.message) : null;
  const delta = choice ? asRecord(choice.delta) : null;
  const text =
    typeof message?.content === "string" ? message.content : typeof delta?.content === "string" ? delta.content : "";
  const output: unknown[] = [];
  if (text) output.push({ type: "message", role: "assistant", content: [{ type: "output_text", text }] });
  const rawCalls =
    message && Array.isArray(message.tool_calls)
      ? message.tool_calls
      : delta && Array.isArray(delta.tool_calls)
        ? delta.tool_calls
        : [];
  const { calls, output: callOutput } = assembleStreamedToolCalls([{ tool_calls: rawCalls }]);
  output.push(...callOutput);
  const usageRecord = record ? asRecord(record.usage) : null;
  let usage: StreamEvent | null = null;
  if (usageRecord) {
    const input = typeof usageRecord.prompt_tokens === "number" ? usageRecord.prompt_tokens : 0;
    const outputTokens = typeof usageRecord.completion_tokens === "number" ? usageRecord.completion_tokens : 0;
    const total = typeof usageRecord.total_tokens === "number" ? usageRecord.total_tokens : input + outputTokens;
    if (input || outputTokens) usage = { type: "usage", usage: { inputTokens: input, outputTokens, totalTokens: total } };
  }
  return { text, calls, output, usage };
}

