import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteConversation, folderBelongs, getConversation, listMessages, updateConversation } from "@/lib/db/repo";
import { logServerError } from "@/lib/log";
import { apiUser } from "@/lib/session";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  pinned: z.boolean().optional(),
  folderId: z.string().uuid().nullable().optional(),
});

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const { id } = await context.params;
  try {
    const conversation = await getConversation(user.id, id);
    if (!conversation) return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 });
    const messages = await listMessages(id);
    return NextResponse.json({
      conversation: {
        id: conversation.id,
        title: conversation.title,
        pinned: conversation.pinned,
        folderId: conversation.folderId,
      },
      messages: messages.map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        attachments: message.attachments,
        usage: message.usage,
        createdAt: message.createdAt,
      })),
    });
  } catch (error) {
    logServerError("conversation", error);
    return NextResponse.json({ error: "La base de données ne répond pas." }, { status: 503 });
  }
}

export async function PATCH(request: Request, context: Context) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const { id } = await context.params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Modification invalide." }, { status: 400 });
  try {
    const conversation = await getConversation(user.id, id);
    if (!conversation) return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 });
    if (parsed.data.folderId && !(await folderBelongs(user.id, parsed.data.folderId))) {
      return NextResponse.json({ error: "Ce dossier n'existe pas." }, { status: 404 });
    }
    await updateConversation(user.id, id, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError("conversation", error);
    return NextResponse.json({ error: "La modification a échoué." }, { status: 503 });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const { id } = await context.params;
  try {
    await deleteConversation(user.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError("conversation", error);
    return NextResponse.json({ error: "La suppression a échoué." }, { status: 503 });
  }
}
