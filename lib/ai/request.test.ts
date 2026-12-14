import { describe, expect, it } from "vitest";
import { XingchiError } from "./errors";
import {
  assertXingchiUrl,
  buildChatCompletionsBody,
  buildResponsesBody,
  dummyTool,
  joinUrl,
  xingchiHeaders,
} from "./request";
import type { ModelMessage } from "./types";

const messages: ModelMessage[] = [{ role: "user", parts: [{ type: "text", text: "Bonjour" }] }];

const base = {
  model: "gpt-6.1-sol",
  instructions: "Tu es Richo.",
  messages,
  maxOutputTokens: 128,
  reasoningEffort: "medium" as const,
  sendTemperature: false,
  stream: true,
};

describe("requêtes Xingchi", () => {
  it("n'envoie ni température ni en-tête acteur par défaut", () => {
    const body = buildResponsesBody(base);
    expect(body.temperature).toBeUndefined();
    expect(body.reasoning).toEqual({ effort: "medium" });
    const headers = xingchiHeaders("sk-test-secret-value");
    expect(headers["x-openai-actor-authorization"]).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("sk-test");
  });

  it("ajoute la température seulement si on le demande", () => {
    const body = buildResponsesBody({ ...base, sendTemperature: true, temperature: 0.4 });
    expect(body.temperature).toBe(0.4);
  });

  it("refuse les outils sur chat completions", () => {
    expect(() => buildChatCompletionsBody({ ...base, tools: [dummyTool("flat")] })).toThrow(XingchiError);
  });

  it("construit l'URL des modèles sans doubler le chemin", () => {
    expect(joinUrl("https://api.xingchiapi.com/v1/", "/models")).toBe("https://api.xingchiapi.com/v1/models");
  });

  it("refuse une URL en clair", () => {
    expect(() => assertXingchiUrl("http://example.com/v1")).toThrow(/momentanément indisponible/);
  });
});
