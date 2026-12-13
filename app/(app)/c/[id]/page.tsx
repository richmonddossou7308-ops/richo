import { notFound } from "next/navigation";
import { Thread } from "@/components/chat/thread";
import type { ChatMessageView } from "@/lib/ai/types";
import { getConversation, listMessages } from "@/lib/db/repo";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const conversation = await getConversation(user.id, id);
  if (!conversation) notFound();
  const rows = await listMessages(id);
  const messages: ChatMessageView[] = rows.map((message) => ({
    id: message.id,
    role: message.role,
    content: message.content,
    attachments: message.attachments,
    usage: message.usage,
    createdAt: message.createdAt,
  }));
  return <Thread conversationId={id} initialTitle={conversation.title} initialMessages={messages} />;
}
