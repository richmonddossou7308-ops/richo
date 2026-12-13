import "server-only";

import { isImageMime } from "../files/sniff";
import { readUpload } from "../files/store";
import type { ContentPart, ModelMessage } from "./types";
import type { listMessages } from "../db/repo";

type History = Awaited<ReturnType<typeof listMessages>>;

const IMAGE_LIMIT = 4 * 1024 * 1024;

/** Prépare l'historique réellement envoyé au modèle, sans réinjecter toutes les images anciennes. */
export async function toModelMessages(userId: string, history: History): Promise<ModelMessage[]> {
  let lastUser = -1;
  history.forEach((message, index) => {
    if (message.role === "user") lastUser = index;
  });
  const start = Math.max(0, history.length - 30);
  const omitted = start > 0;
  const messages: ModelMessage[] = [];
  if (omitted) {
    messages.push({
      role: "user",
      parts: [
        {
          type: "text",
          text: "Les messages plus anciens ne sont pas tous inclus dans ce tour. Rien n'a été résumé automatiquement.",
        },
      ],
    });
    messages.push({ role: "assistant", parts: [{ type: "text", text: "Compris. Je continue avec ce que j'ai sous les yeux." }] });
  }

  for (let index = start; index < history.length; index += 1) {
    const message = history[index];
    if (!message) continue;
    const parts: ContentPart[] = [];
    const notes: string[] = [];
    if (message.content.trim()) notes.push(message.content.trim());
    for (const attachment of message.stored) {
      if (attachment.extractedText) {
        notes.push(`[Fichier « ${attachment.name} » — texte extrait]\n${attachment.extractedText}`);
      } else if (isImageMime(attachment.mime) && index !== lastUser) {
        notes.push(`[Image « ${attachment.name} » jointe plus tôt, non renvoyée dans ce tour.]`);
      } else if (!isImageMime(attachment.mime)) {
        notes.push(`[Fichier « ${attachment.name} » joint, sans texte extractible.]`);
      }
    }
    if (notes.length > 0) parts.push({ type: "text", text: notes.join("\n\n") });

    if (message.role === "user" && index === lastUser) {
      for (const attachment of message.stored) {
        if (!isImageMime(attachment.mime)) continue;
        try {
          const bytes = await readUpload(userId, attachment.id);
          if (bytes.byteLength > IMAGE_LIMIT) {
            parts.push({ type: "text", text: `[Image « ${attachment.name} » trop lourde pour le modèle (4 Mo maximum).]` });
            continue;
          }
          const dataUrl = `data:${attachment.mime};base64,${Buffer.from(bytes).toString("base64")}`;
          parts.push({ type: "image", dataUrl });
        } catch {
          parts.push({ type: "text", text: `[Image « ${attachment.name} » introuvable.]` });
        }
      }
    }
    if (parts.length === 0) parts.push({ type: "text", text: "…" });
    messages.push({ role: message.role, parts });
  }
  return messages;
}
