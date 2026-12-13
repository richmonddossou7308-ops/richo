import { Shell } from "@/components/layout/shell";
import { listConversations } from "@/lib/db/repo";
import { logServerError } from "@/lib/log";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  let conversations: Awaited<ReturnType<typeof listConversations>> = [];
  let dbOk = true;
  try {
    conversations = await listConversations(user.id);
  } catch (error) {
    dbOk = false;
    logServerError("layout", error);
  }

  return (
    <>
      <div className="halo" aria-hidden="true" />
      <Shell
        name={user.name}
        dbOk={dbOk}
        conversations={conversations.slice(0, 12).map((item) => ({
          id: item.id,
          title: item.title,
          pinned: item.pinned,
        }))}
      >
        {children}
      </Shell>
    </>
  );
}
