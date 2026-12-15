import { describe, expect, it } from "vitest";
import type { ChatMessageView } from "@/lib/ai/types";
import { mergeServerMessages } from "./merge";

function msg(id: string, role: "user" | "assistant", content: string): ChatMessageView {
  return { id, role, content, attachments: [], usage: null, createdAt: "2026-12-15T10:00:00.000Z" };
}

describe("mergeServerMessages", () => {
  it("garde tout l'historique serveur, dans l'ordre, sur plusieurs échanges", () => {
    const server = [
      msg("u1", "user", "Salut"),
      msg("a1", "assistant", "Salut !"),
      msg("u2", "user", "Tu peux générer des images ?"),
      msg("a2", "assistant", "Pas encore, mais je peux…"),
      msg("u3", "user", "Et un document ?"),
      msg("a3", "assistant", "Voici ton document."),
    ];
    const local = [msg("u1", "user", "Salut"), msg("pending-1", "assistant", "Salut !")];
    expect(mergeServerMessages(local, server).map((m) => m.id)).toEqual(["u1", "a1", "u2", "a2", "u3", "a3"]);
  });

  it("conserve une réponse locale non encore persistée", () => {
    const server = [msg("u1", "user", "Salut"), msg("a1", "assistant", "Salut !"), msg("u2", "user", "Encore")];
    const local = [...server, msg("pending-2", "assistant", "Réponse en cours")];
    expect(mergeServerMessages(local, server).map((m) => m.content)).toEqual([
      "Salut",
      "Salut !",
      "Encore",
      "Réponse en cours",
    ]);
  });

  it("ne duplique pas un message local déjà persisté sous un autre id", () => {
    const server = [msg("u1", "user", "Salut"), msg("a1", "assistant", "Salut !")];
    const local = [msg("local-u", "user", "Salut"), msg("pending-1", "assistant", "Salut !")];
    expect(mergeServerMessages(local, server)).toHaveLength(2);
  });

  it("ignore les placeholders vides", () => {
    const server = [msg("u1", "user", "Salut")];
    const local = [msg("u1", "user", "Salut"), msg("pending-1", "assistant", "")];
    expect(mergeServerMessages(local, server).map((m) => m.id)).toEqual(["u1"]);
  });
});
