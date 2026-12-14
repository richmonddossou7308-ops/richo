import type { StreamEvent, TokenUsage } from "./types";

export type SseFrame = { event: string | null; data: string };

/** Découpe un bloc SSE (séparé par une ligne vide) en événement et données. */
export function parseSseBlock(block: string): SseFrame | null {
  const lines = block.split(/\r?\n/).filter((line) => line.length > 0 && !line.startsWith(":"));
  if (lines.length === 0) return null;
  let event: string | null = null;
  const data: string[] = [];
  for (const line of lines) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trim());
  }
  if (data.length === 0) return null;
  return { event, data: data.join("\n") };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function usageFrom(value: unknown): TokenUsage | null {
  const record = asRecord(value);
  if (!record) return null;
  const input = record.input_tokens ?? record.prompt_tokens;
  const output = record.output_tokens ?? record.completion_tokens;
  if (typeof input !== "number" && typeof output !== "number") return null;
  const inputTokens = typeof input === "number" ? input : 0;
  const outputTokens = typeof output === "number" ? output : 0;
  const total = record.total_tokens;
  return {
    inputTokens,
    outputTokens,
    totalTokens: typeof total === "number" ? total : inputTokens + outputTokens,
  };
}

/**
 * Traduit un événement du flux en quelque chose d'affichable.
 * Le raisonnement brut n'est jamais renvoyé : seulement un état, ou un résumé court.
 */
export function interpretPayload(payload: unknown): StreamEvent | null {
  const record = asRecord(payload);
  if (!record) return null;

  const choice = Array.isArray(record.choices) ? asRecord(record.choices[0]) : null;
  const delta = choice ? asRecord(choice.delta) : null;
  if (delta && typeof delta.content === "string" && delta.content.length > 0) {
    return { type: "text", delta: delta.content };
  }
  const choiceUsage = choice ? usageFrom(choice) : null;
  const rootUsage = usageFrom(record.usage);
  if (rootUsage) return { type: "usage", usage: rootUsage };
  if (choiceUsage) return { type: "usage", usage: choiceUsage };

  const type = typeof record.type === "string" ? record.type : "";
  if (type === "response.output_text.delta" && typeof record.delta === "string") {
    return { type: "text", delta: record.delta };
  }
  if (type.includes("reasoning_summary") && typeof record.delta === "string") {
    const text = record.delta.replace(/\s+/g, " ").trim().slice(0, 180);
    return text ? { type: "status", text } : { type: "status", text: "Richo réfléchit…" };
  }
  if (type.includes("reasoning")) return { type: "status", text: "Richo réfléchit…" };

  const response = asRecord(record.response);
  const completed = usageFrom(response?.usage);
  if (type === "response.completed" && completed) return { type: "usage", usage: completed };
  if (type === "response.failed" || type === "error") {
    return { type: "status", text: "La réponse s'est interrompue." };
  }
  return null;
}

export function readOutputText(payload: unknown): string {
  const record = asRecord(payload);
  if (!record) return "";
  if (typeof record.output_text === "string") return record.output_text;
  const output = Array.isArray(record.output) ? record.output : [];
  const chunks: string[] = [];
  for (const item of output) {
    const row = asRecord(item);
    if (!row) continue;
    if (row.type === "output_text" && typeof row.text === "string") chunks.push(row.text);
    if (!Array.isArray(row.content)) continue;
    for (const part of row.content) {
      const piece = asRecord(part);
      if (piece && typeof piece.text === "string") chunks.push(piece.text);
    }
  }
  return chunks.join("");
}

export type ToolCall = { callId: string; name: string; arguments: string };

export function readToolCalls(payload: unknown): ToolCall[] {
  const record = asRecord(payload);
  const output = record && Array.isArray(record.output) ? record.output : [];
  const calls: ToolCall[] = [];
  for (const item of output) {
    const row = asRecord(item);
    if (!row || (row.type !== "function_call" && row.type !== "tool_call")) continue;
    const name = typeof row.name === "string" ? row.name : "";
    const callId = typeof row.call_id === "string" ? row.call_id : typeof row.id === "string" ? row.id : name;
    const args = typeof row.arguments === "string" ? row.arguments : JSON.stringify(row.arguments ?? {});
    if (name) calls.push({ callId, name, arguments: args });
  }
  return calls;
}

export function readOutputItems(payload: unknown): unknown[] {
  const record = asRecord(payload);
  return record && Array.isArray(record.output) ? record.output : [];
}

export function hasFunctionCall(payload: unknown): boolean {
  const record = asRecord(payload);
  const output = record && Array.isArray(record.output) ? record.output : [];
  return output.some((item) => {
    const row = asRecord(item);
    return row?.type === "function_call" || row?.type === "tool_call";
  });
}

export function parseModelIds(payload: unknown): string[] {
  const record = asRecord(payload);
  const data = Array.isArray(payload) ? payload : record && Array.isArray(record.data) ? record.data : [];
  const ids: string[] = [];
  for (const item of data) {
    if (typeof item === "string") ids.push(item);
    else {
      const row = asRecord(item);
      if (row && typeof row.id === "string") ids.push(row.id);
    }
  }
  return ids;
}

export function suggestModels(ids: string[], configured: string): string[] {
  const exact = ids.filter((id) => id === configured);
  const close = ids.filter((id) => id !== configured && /gpt-?6|sol/i.test(id));
  return [...exact, ...close].slice(0, 8);
}
