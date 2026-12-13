import { NextResponse } from "next/server";
import { z } from "zod";
import { createConversation, listConversations, listFolders } from "@/lib/db/repo";
import { addUserTurn } from "@/lib/files/prepare";
import { logServerError } from "@/lib/log";
import { apiUser } from "@/lib/session";

const schema = z.object({
  content: z.string().max(20_000).optional(),
  attachmentIds: z.array(z.string().uuid()).max(4).optional(),
  query: z.string().max(200).optional(),
});

export async function GET(request: Request) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const query = new URL(request.url).searchParams.get("q") ?? "";
  try {
    const [conversations, folders] = await Promise.all([
      listConversations(user.id, query),
      listFolders(user.id),
    ]);
    return NextResponse.json({
      conversations: conversations.map((item) => ({
        id: item.id,
        title: item.title,
        pinned: item.pinned,
        folderId: item.folderId,
        updatedAt: item.updatedAt,
      })),
      folders: folders.map((item) => ({ id: item.id, name: item.name })),
    });
  } catch (error) {
    logServerError("conversations", error);
    return NextResponse.json({ error: "La base de données ne répond pas." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const body: unknown = await request.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Message invalide." }, { status: 400 });
  const content = parsed.data.content?.trim() ?? "";
  const attachmentIds = parsed.data.attachmentIds ?? [];
  if (!content && attachmentIds.length === 0) {
    return NextResponse.json({ error: "Écrivez un message ou joignez un fichier." }, { status: 400 });
  }
  try {
    const id = await createConversation(user.id);
    await addUserTurn({ userId: user.id, conversationId: id, content, attachmentIds });
    return NextResponse.json({ id, awaitingReply: true });
  } catch (error) {
    logServerError("conversations", error);
    const message = error instanceof Error && error.message.startsWith("Fichier") ? error.message : "La conversation n'a pas pu être créée.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
