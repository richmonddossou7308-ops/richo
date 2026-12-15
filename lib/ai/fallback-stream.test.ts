import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { completeTurnFallback, streamFallback } from "./fallback";

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.RICHO_FALLBACK_API_KEY;
  delete process.env.RICHO_FALLBACK_BASE_URL;
  delete process.env.RICHO_FALLBACK_MODEL;
});

function configure() {
  process.env.RICHO_FALLBACK_API_KEY = "cle-factice";
  process.env.RICHO_FALLBACK_BASE_URL = "http://127.0.0.1:4020/v1";
  process.env.RICHO_FALLBACK_MODEL = "modele-test";
}

describe("secours : appels réels simulés", () => {
  it("tour complet avec appel d'outil", async () => {
    configure();
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return Response.json({
        choices: [
          {
            message: {
              content: null,
              tool_calls: [{ id: "c1", type: "function", function: { name: "web_search", arguments: '{"query":"Cotonou"}' } }],
            },
          },
        ],
        usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const turn = await completeTurnFallback({
      instructions: "Tu es Richo.",
      input: [{ role: "user", content: [{ type: "input_text", text: "Cherche" }] }],
      tools: [{ type: "function", name: "web_search", description: "Recherche", parameters: { type: "object", properties: {} } }],
      maxOutputTokens: 256,
      temperature: null,
      sendTemperature: false,
    });
    expect(turn.calls[0].name).toBe("web_search");
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(body.model).toBe("modele-test");
    expect(Array.isArray(body.tools)).toBe(true);
  });

  it("réponse en flux, morceau par morceau", async () => {
    configure();
    const sse =
      'data: {"choices":[{"delta":{"content":"Bonjour "}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":"Richmond"}}]}\n\n' +
      "data: [DONE]\n\n";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(sse, { headers: { "content-type": "text/event-stream" } })),
    );
    const chunks: string[] = [];
    for await (const event of streamFallback({
      instructions: "Tu es Richo.",
      messages: [{ role: "user", parts: [{ type: "text", text: "Salut" }] }],
      maxOutputTokens: 256,
      temperature: null,
      sendTemperature: false,
    })) {
      if (event.type === "text") chunks.push(event.delta);
    }
    expect(chunks.join("")).toBe("Bonjour Richmond");
  });
});
