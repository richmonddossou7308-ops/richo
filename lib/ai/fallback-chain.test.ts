import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { completeTurn } from "./xingchi";
import { completeTurnFallback, probeFallback, streamFallback } from "./fallback";

const ENV_KEYS = [
  "XINGCHI_API_KEY",
  "XINGCHI_BASE_URL",
  "XINGCHI_MODEL",
  "RICHO_FALLBACK_API_KEY",
  "RICHO_FALLBACK_BASE_URL",
  "RICHO_FALLBACK_MODEL",
  "RICHO_FALLBACK2_API_KEY",
  "RICHO_FALLBACK2_BASE_URL",
  "RICHO_FALLBACK2_MODEL",
] as const;

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of ENV_KEYS) delete process.env[key];
});

function configureChain() {
  process.env.XINGCHI_API_KEY = "cle-principale-factice";
  process.env.XINGCHI_BASE_URL = "http://127.0.0.1:4010/v1";
  process.env.XINGCHI_MODEL = "gpt-6.1-sol";
  process.env.RICHO_FALLBACK_API_KEY = "cle-secours1-factice";
  process.env.RICHO_FALLBACK_BASE_URL = "http://127.0.0.1:4020/v1";
  process.env.RICHO_FALLBACK_MODEL = "modele-secours1";
  process.env.RICHO_FALLBACK2_API_KEY = "cle-secours2-factice";
  process.env.RICHO_FALLBACK2_BASE_URL = "http://127.0.0.1:4030/v1";
  process.env.RICHO_FALLBACK2_MODEL = "modele-secours2:free";
}

function chatReply(text: string) {
  return Response.json({
    choices: [{ message: { content: text, tool_calls: [] } }],
    usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
  });
}

const turnInput = {
  model: "gpt-6.1-sol",
  instructions: "Tu es Richo.",
  input: [{ role: "user", content: [{ type: "input_text", text: "Salut" }] }],
  tools: [
    { type: "function", name: "web_search", description: "Recherche", parameters: { type: "object", properties: {} } },
  ],
  maxOutputTokens: 256,
  reasoningEffort: "low" as const,
  temperature: null,
  sendTemperature: false,
  headerRequired: false,
};

describe("chaîne principal → secours 1 → secours 2", () => {
  it("principal 403, secours 1 quota 429, secours 2 répond avec outil", async () => {
    configureChain();
    const urls: string[] = [];
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      void _init;
      urls.push(url);
      if (url.includes(":4010")) return new Response('{"error":{"code":"client_not_allowed"}}', { status: 403 });
      if (url.includes(":4020")) return new Response('{"error":{"message":"quota"}}', { status: 429 });
      return Response.json({
        choices: [
          {
            message: {
              content: null,
              tool_calls: [
                { id: "c2", type: "function", function: { name: "web_search", arguments: '{"query":"Calavi"}' } },
              ],
            },
          },
        ],
        usage: { prompt_tokens: 4, completion_tokens: 3, total_tokens: 7 },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const turn = await completeTurn(turnInput);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toContain(":4010");
    expect(urls[1]).toContain(":4020");
    expect(urls[2]).toContain(":4030");
    expect(turn.calls[0].name).toBe("web_search");
    const body2 = JSON.parse(String(fetchMock.mock.calls[2][1]?.body)) as Record<string, unknown>;
    expect(body2.model).toBe("modele-secours2:free");
    expect(Array.isArray(body2.tools)).toBe(true);
  });

  it("secours 1 répond : le secours 2 n'est jamais appelé", async () => {
    configureChain();
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        urls.push(url);
        if (url.includes(":4010")) return new Response("refus", { status: 403 });
        return chatReply("Bonjour Richmond");
      }),
    );
    const turn = await completeTurn(turnInput);
    expect(turn.text).toBe("Bonjour Richmond");
    expect(urls).toHaveLength(2);
    expect(urls.some((url) => url.includes(":4030"))).toBe(false);
  });

  it("flux : secours 1 en 429 avant tout texte, secours 2 diffuse", async () => {
    configureChain();
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        urls.push(url);
        if (url.includes(":4020")) return new Response("quota", { status: 429 });
        return new Response(
          'data: {"choices":[{"delta":{"content":"Salut "}}]}\n\n' +
            'data: {"choices":[{"delta":{"content":"Richmond"}}]}\n\n' +
            "data: [DONE]\n\n",
          { headers: { "content-type": "text/event-stream" } },
        );
      }),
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
    expect(chunks.join("")).toBe("Salut Richmond");
    expect(urls).toHaveLength(2);
  });

  it("flux : texte déjà affiché, pas de bascule en plein milieu", async () => {
    configureChain();
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        urls.push(url);
        if (url.includes(":4020")) {
          return new Response(
            'data: {"choices":[{"delta":{"content":"Début"}}]}\n\n' +
              'data: {"error":{"code":429,"message":"quota"}}\n\n',
            { headers: { "content-type": "text/event-stream" } },
          );
        }
        return chatReply("ne doit pas arriver");
      }),
    );
    const chunks: string[] = [];
    await expect(async () => {
      for await (const event of streamFallback({
        instructions: "Tu es Richo.",
        messages: [{ role: "user", parts: [{ type: "text", text: "Salut" }] }],
        maxOutputTokens: 256,
        temperature: null,
        sendTemperature: false,
      })) {
        if (event.type === "text") chunks.push(event.delta);
      }
    }).rejects.toThrow("très demandé");
    expect(chunks.join("")).toBe("Début");
    expect(urls).toHaveLength(1);
  });

  it("sonde : secours 1 muet, secours 2 répond, statut simple vrai", async () => {
    configureChain();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes(":4020")) return new Response("quota", { status: 429 });
        return chatReply("ok");
      }),
    );
    await expect(probeFallback()).resolves.toBe(true);
  });

  it("défauts secours 2 : base et modèle gratuit, en-têtes d'attribution", async () => {
    process.env.RICHO_FALLBACK2_API_KEY = "cle-secours2-factice";
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return chatReply("ok");
    });
    vi.stubGlobal("fetch", fetchMock);
    const turn = await completeTurnFallback({
      instructions: "Tu es Richo.",
      input: [{ role: "user", content: [{ type: "input_text", text: "Salut" }] }],
      tools: [],
      maxOutputTokens: 64,
      temperature: null,
      sendTemperature: false,
    });
    expect(turn.text).toBe("ok");
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://openrouter.ai/api/v1/chat/completions");
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers["HTTP-Referer"]).toBe("https://richo-one.vercel.app");
    expect(headers["X-Title"]).toBe("Richo");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.model).toBe("z-ai/glm-5.3:free");
    expect(body.reasoning).toEqual({ effort: "low", exclude: true });
  });

  it("signature Gemini réémise vers le secours 1, retirée vers le secours 2", async () => {
    configureChain();
    const bodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
        if (url.includes("googleapis.com")) return new Response("quota", { status: 429 });
        return chatReply("suite");
      }),
    );
    // Secours 1 pointé sur l'hôte qui exige la signature.
    process.env.RICHO_FALLBACK_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
    const input = {
      instructions: "Tu es Richo.",
      input: [
        { role: "user", content: [{ type: "input_text", text: "Cherche" }] },
        {
          type: "function_call",
          call_id: "c1",
          name: "web_search",
          arguments: '{"query":"Cotonou"}',
          extra_content: { google: { thought_signature: "signature-opaque" } },
        },
        { type: "function_call_output", call_id: "c1", output: "résultat" },
      ],
      tools: [],
      maxOutputTokens: 64,
      temperature: null,
      sendTemperature: false,
    };
    const turn = await completeTurnFallback(input);
    expect(turn.text).toBe("suite");
    const messagesOf = (body: Record<string, unknown>) =>
      (body.messages as Array<Record<string, unknown>>).find((message) => message.role === "assistant");
    const first = messagesOf(bodies[0]);
    const firstCall = (first?.tool_calls as Array<Record<string, unknown>>)[0];
    expect(firstCall.extra_content).toEqual({ google: { thought_signature: "signature-opaque" } });
    const second = messagesOf(bodies[1]);
    const secondCall = (second?.tool_calls as Array<Record<string, unknown>>)[0];
    expect(secondCall.extra_content).toBeUndefined();
  });
});
