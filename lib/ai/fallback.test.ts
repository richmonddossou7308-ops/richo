import { describe, expect, it } from "vitest";
import { parseChatTurn, sanitizeSchema, toChatTools, transcriptToChatMessages } from "./fallback-format";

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
