import "server-only";

import { addMessage, getUpload, maybeTitle } from "../db/repo";
import type { StoredAttachment } from "../ai/types";
import { extractPdfText } from "./pdf";
import { readUpload } from "./store";

export async function addUserTurn(input: {
  userId: string;
  conversationId: string;
  content: string;
  attachmentIds: string[];
}) {
  const attachments: StoredAttachment[] = [];
  for (const id of input.attachmentIds) {
    const upload = await getUpload(input.userId, id);
    if (!upload) throw new Error("Fichier introuvable ou non autorisé.");
    const stored: StoredAttachment = {
      id: upload.id,
      name: upload.filename,
      mime: upload.mime,
      size: upload.size,
    };
    if (upload.mime === "application/pdf") {
      const bytes = await readUpload(input.userId, upload.id);
      stored.extractedText = await extractPdfText(bytes);
    } else if (upload.mime.startsWith("text/") || upload.mime === "application/json") {
      const bytes = await readUpload(input.userId, upload.id);
      const text = new TextDecoder().decode(bytes).replace(/\u0000/g, "").trim();
      stored.extractedText = text.length > 80_000 ? `${text.slice(0, 80_000)}\n\n[Texte tronqué.]` : text;
    }
    attachments.push(stored);
  }
  await addMessage({
    conversationId: input.conversationId,
    role: "user",
    content: input.content,
    attachments,
  });
  await maybeTitle(input.conversationId, input.content || attachments[0]?.name || "Nouvelle conversation");
}
