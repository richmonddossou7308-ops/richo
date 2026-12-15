import { describe, expect, it } from "vitest";
import { assembleStreamedToolCalls, parseChatTurn, sanitizeSchema, toChatTools, transcriptToChatMessages } from "./fallback-format";

describe("secours : conversion des outils", () => {
  it("transforme un outil plat en format imbriqué et nettoie le schéma", () => {
    const tools = toChatTools([
      {
        type: "function",
        name: "web_search",
        description: "Recherche",
        parameters: {
          type: "object",
          properties: { query: { type: "string" } },
          required: ["query"],
          additionalProperties: false,
        },
      },
      { type: "web_search" },
    ]);
    expect(tools).toHaveLength(1);
    expect(tools[0]).toEqual({
      type: "function",
      function: {
        name: "web_search",
        description: "Recherche",
        parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
      },
    });
  });

  it("sanitizeSchema retire les clés strictes en profondeur", () => {
    expect(sanitizeSchema({ type: "object", additionalProperties: false, properties: { a: { type: "string", strict: true } } })).toEqual({
      type: "object",
      properties: { a: { type: "string" } },
    });
  });
});

describe("secours : transcription", () => {
  it("convertit messages, appels d'outils et résultats", () => {
    const messages = transcriptToChatMessages("Tu es Richo.", [
      { role: "user", content: [{ type: "input_text", text: "Cherche Cotonou" }] },
      { type: "function_call", call_id: "c1", name: "web_search", arguments: '{"query":"Cotonou"}' },
      { type: "function_call_output", call_id: "c1", output: "Résultat" },
    ]) as Array<Record<string, unknown>>;
    expect(messages[0]).toEqual({ role: "system", content: "Tu es Richo." });
    expect(messages[1]).toEqual({ role: "user", content: "Cherche Cotonou" });
    expect(messages[2].role).toBe("assistant");
    expect(messages[3]).toEqual({ role: "tool", tool_call_id: "c1", content: "Résultat" });
  });
});

describe("secours : réponse", () => {
  it("lit texte, appels d'outils et usage", () => {
    const turn = parseChatTurn({
      choices: [
        {
          message: {
            content: "Je cherche.",
            tool_calls: [{ id: "c9", type: "function", function: { name: "web_search", arguments: '{"query":"x"}' } }],
          },
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    });
    expect(turn.text).toBe("Je cherche.");
    expect(turn.calls).toEqual([{ callId: "c9", name: "web_search", arguments: '{"query":"x"}' }]);
    expect(turn.usage).toEqual({ type: "usage", usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 } });
  });
});

describe("secours : signature de raisonnement (Gemini 3)", () => {
  const extra = { google: { thought_signature: "signature-opaque-123" } };

  it("capture extra_content en non-streaming, hors de l'activité visible", () => {
    const turn = parseChatTurn({
      choices: [
        {
          message: {
            content: null,
            tool_calls: [
              { id: "c1", type: "function", function: { name: "update_plan", arguments: '{"steps":["a"]}' }, extra_content: extra },
            ],
          },
        },
      ],
    });
    expect(turn.calls).toEqual([{ callId: "c1", name: "update_plan", arguments: '{"steps":["a"]}' }]);
    expect(JSON.stringify(turn.calls)).not.toContain("signature-opaque-123");
    expect(turn.output).toEqual([
      { type: "function_call", call_id: "c1", name: "update_plan", arguments: '{"steps":["a"]}', extra_content: extra },
    ]);
  });

  it("réémet la signature telle quelle sur l'appel rejoué avec son résultat", () => {
    const turn = parseChatTurn({
      choices: [
        {
          message: {
            content: null,
            tool_calls: [
              { id: "c1", type: "function", function: { name: "update_plan", arguments: '{"steps":["a"]}' }, extra_content: extra },
            ],
          },
        },
      ],
    });
    const messages = transcriptToChatMessages("Tu es Richo.", [
      { role: "user", content: [{ type: "input_text", text: "Planifie" }] },
      ...turn.output,
      { type: "function_call_output", call_id: "c1", output: "Plan mis à jour." },
    ]) as Array<Record<string, unknown>>;
    expect(messages[2]).toEqual({
      role: "assistant",
      content: null,
      tool_calls: [
        { id: "c1", type: "function", function: { name: "update_plan", arguments: '{"steps":["a"]}' }, extra_content: extra },
      ],
    });
    expect(messages[3]).toEqual({ role: "tool", tool_call_id: "c1", content: "Plan mis à jour." });
  });

  it("appels parallèles : un seul message assistant, signature sur le premier seulement", () => {
    const messages = transcriptToChatMessages("Tu es Richo.", [
      { type: "function_call", call_id: "c1", name: "web_search", arguments: '{"query":"a"}', extra_content: extra },
      { type: "function_call", call_id: "c2", name: "web_search", arguments: '{"query":"b"}' },
      { type: "function_call_output", call_id: "c1", output: "A" },
      { type: "function_call_output", call_id: "c2", output: "B" },
    ]) as Array<Record<string, unknown>>;
    expect(messages).toHaveLength(4);
    const toolCalls = messages[1].tool_calls as Array<Record<string, unknown>>;
    expect(toolCalls).toHaveLength(2);
    expect(toolCalls[0].extra_content).toEqual(extra);
    expect(toolCalls[1]).not.toHaveProperty("extra_content");
    expect(messages[2]).toEqual({ role: "tool", tool_call_id: "c1", content: "A" });
    expect(messages[3]).toEqual({ role: "tool", tool_call_id: "c2", content: "B" });
  });

  it("streaming : signature capturée sur un delta de continuation, arguments assemblés", () => {
    const { calls, output } = assembleStreamedToolCalls([
      { tool_calls: [{ index: 0, id: "c1", type: "function", function: { name: "update_plan", arguments: '{"steps":' } }] },
      { tool_calls: [{ index: 0, function: { arguments: '["a"]}' }, extra_content: extra }] },
    ]);
    expect(calls).toEqual([{ callId: "c1", name: "update_plan", arguments: '{"steps":["a"]}' }]);
    expect(output).toEqual([
      { type: "function_call", call_id: "c1", name: "update_plan", arguments: '{"steps":["a"]}', extra_content: extra },
    ]);
  });

  it("sans signature, aucun extra_content n'est inventé ni ajouté", () => {
    const turn = parseChatTurn({
      choices: [
        { message: { content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "web_search", arguments: "{}" } }] } },
      ],
    });
    expect(turn.output[0]).not.toHaveProperty("extra_content");
    const messages = transcriptToChatMessages("Tu es Richo.", [
      ...turn.output,
      { type: "function_call_output", call_id: "c1", output: "ok" },
    ]) as Array<Record<string, unknown>>;
    const toolCalls = messages[1].tool_calls as Array<Record<string, unknown>>;
    expect(toolCalls[0]).not.toHaveProperty("extra_content");
  });
});
