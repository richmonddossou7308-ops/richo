import { describe, expect, it } from "vitest";
import { hasFunctionCall, interpretPayload, parseModelIds, parseSseBlock, readOutputText, readToolCalls, suggestModels } from "./sse";

describe("flux SSE", () => {
  it("lit un bloc data", () => {
    expect(parseSseBlock("event: response.output_text.delta\ndata: {\"delta\":\"Bon\"}")).toEqual({
      event: "response.output_text.delta",
      data: "{\"delta\":\"Bon\"}",
    });
  });

  it("affiche le texte et cache la chaîne de pensée", () => {
    expect(interpretPayload({ type: "response.output_text.delta", delta: "Bon" })).toEqual({
      type: "text",
      delta: "Bon",
    });
    const hidden = interpretPayload({ type: "response.reasoning_text.delta", delta: "plan secret interne" });
    expect(hidden).toEqual({ type: "status", text: "Richo réfléchit…" });
    expect(JSON.stringify(hidden)).not.toContain("secret");
  });

  it("garde un résumé court", () => {
    expect(interpretPayload({ type: "response.reasoning_summary_text.delta", delta: "Je compare 3 sources." })).toEqual({
      type: "status",
      text: "Je compare 3 sources.",
    });
  });

  it("lit aussi le format chat completions", () => {
    expect(interpretPayload({ choices: [{ delta: { content: "Salut" } }] })).toEqual({
      type: "text",
      delta: "Salut",
    });
  });

  it("lit un appel d'outil", () => {
    expect(readToolCalls({ output: [{ type: "function_call", name: "web_search", call_id: "1", arguments: "{\"query\":\"pain\"}" }] })).toEqual([
      { callId: "1", name: "web_search", arguments: "{\"query\":\"pain\"}" },
    ]);
  });

  it("extrait le texte et les modèles", () => {
    expect(readOutputText({ output_text: "ok" })).toBe("ok");
    expect(hasFunctionCall({ output: [{ type: "function_call", name: "richo_sonde" }] })).toBe(true);
    expect(parseModelIds({ data: [{ id: "gpt-6.1-sol" }, { id: "autre" }] })).toEqual(["gpt-6.1-sol", "autre"]);
    expect(suggestModels(["autre", "gpt-6.1-sol"], "gpt-6.1-sol")).toEqual(["gpt-6.1-sol"]);
  });
});
