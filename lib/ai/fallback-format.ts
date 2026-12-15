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

/** Convertit la transcription interne (format Responses) en messages Chat Completions. */
export function transcriptToChatMessages(instructions: string, transcript: unknown[]): unknown[] {
  const messages: unknown[] = [{ role: "system", content: instructions }];
  for (const item of transcript) {
    const record = asRecord(item);
    if (!record) continue;
    if (record.type === "function_call" || record.type === "tool_call") {
      const name = typeof record.name === "string" ? record.name : "";
      if (!name) continue;
      const callId = typeof record.call_id === "string" ? record.call_id : typeof record.id === "string" ? record.id : name;
      const args = typeof record.arguments === "string" ? record.arguments : JSON.stringify(record.arguments ?? {});
      messages.push({
        role: "assistant",
        content: null,
        tool_calls: [{ id: callId, type: "function", function: { name, arguments: args } }],
      });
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

/** Traduit une réponse Chat Completions en tour interne (texte + appels d'outils). */
export function parseChatTurn(payload: unknown): FallbackTurn {
  const record = asRecord(payload);
  const choices = record && Array.isArray(record.choices) ? record.choices : [];
  const choice = asRecord(choices[0]);
  const message = choice ? asRecord(choice.message) : null;
  const text = typeof message?.content === "string" ? message.content : "";
  const calls: ToolCall[] = [];
  const output: unknown[] = [];
  if (text) output.push({ type: "message", role: "assistant", content: [{ type: "output_text", text }] });
  const rawCalls = message && Array.isArray(message.tool_calls) ? message.tool_calls : [];
  for (const raw of rawCalls) {
    const call = asRecord(raw);
    const fn = call ? asRecord(call.function) : null;
    const name = typeof fn?.name === "string" ? fn.name : "";
    if (!name) continue;
    const callId = typeof call?.id === "string" && call.id ? call.id : `call_${calls.length + 1}`;
    const args = typeof fn?.arguments === "string" ? fn.arguments : JSON.stringify(fn?.arguments ?? {});
    calls.push({ callId, name, arguments: args });
    output.push({ type: "function_call", call_id: callId, name, arguments: args });
  }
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

