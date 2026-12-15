import type { ChatMessageView } from "@/lib/ai/types";

/**
 * L'historique serveur est la source de vérité : on l'affiche en entier, dans
 * son ordre. On ne conserve en plus que les messages locaux non encore
 * persistés (réponse en cours ou envoi non confirmé) dont le contenu n'est
 * pas déjà dans l'historique, pour ne jamais perdre ni dupliquer un échange.
 */
export function mergeServerMessages(local: ChatMessageView[], server: ChatMessageView[]): ChatMessageView[] {
  const serverIds = new Set(server.map((message) => message.id));
  const serverContents = new Set(server.map((message) => `${message.role}\u0000${message.content}`));
  const extras = local.filter((message) => {
    if (serverIds.has(message.id)) return false;
    const isLocalOnly = message.id.startsWith("pending-") || message.id.startsWith("local-");
    if (!isLocalOnly) return false;
    if (!message.content.trim() && message.attachments.length === 0) return false;
    return !serverContents.has(`${message.role}\u0000${message.content}`);
  });
  return [...server, ...extras];
}
