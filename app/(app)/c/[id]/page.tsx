import Link from "next/link";
import { Thread } from "@/components/chat/thread";
import type { ChatMessageView } from "@/lib/ai/types";
import { getConversation, listMessages } from "@/lib/db/repo";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const conversation = await getConversation(user.id, id);
  if (!conversation) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <section className="glass rounded-[24px] p-8">
          <h1 className="text-2xl font-semibold">Cette conversation n&apos;est plus là</h1>
          <p className="mt-2 text-muted">Elle a peut-être été créée lors d&apos;un essai précédent. Démarre une nouvelle conversation, Richo est là.</p>
          <Link href="/" className="btn-accent mt-5 inline-flex h-11 items-center rounded-full px-5 text-sm">Nouvelle conversation</Link>
        </section>
      </main>
    );
  }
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
