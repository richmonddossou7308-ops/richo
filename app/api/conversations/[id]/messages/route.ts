import { NextResponse } from "next/server";
import { z } from "zod";
import { getConversation, listMessages } from "@/lib/db/repo";
import { addUserTurn } from "@/lib/files/prepare";
import { logServerError } from "@/lib/log";
import { apiUser } from "@/lib/session";

const schema = z.object({
  content: z.string().max(20_000).optional(),
  attachmentIds: z.array(z.string().uuid()).max(4).optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Message invalide." }, { status: 400 });
  const content = parsed.data.content?.trim() ?? "";
  const attachmentIds = parsed.data.attachmentIds ?? [];
  if (!content && attachmentIds.length === 0) {
    return NextResponse.json({ error: "Écrivez un message ou joignez un fichier." }, { status: 400 });
  }
  try {
    const conversation = await getConversation(user.id, id);
    if (!conversation) return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 });
    await addUserTurn({ userId: user.id, conversationId: id, content, attachmentIds });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError("message", error);
    const message = error instanceof Error && /Fichier|introuvable/.test(error.message) ? error.message : "Le message n'a pas pu être enregistré.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const { id } = await context.params;
  const conversation = await getConversation(user.id, id);
  if (!conversation) return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 });
  const rows = await listMessages(id);
  return NextResponse.json({
    messages: rows.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      attachments: message.attachments,
      usage: message.usage,
      createdAt: message.createdAt,
    })),
  });
}
