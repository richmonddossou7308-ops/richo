import { HistoryBrowser } from "@/components/history/history-browser";
import { listConversations, listFolders } from "@/lib/db/repo";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const user = await requireUser();
  const [items, folders] = await Promise.all([listConversations(user.id), listFolders(user.id)]);
  return (
    <HistoryBrowser
      initialItems={items.map((item) => ({
        id: item.id,
        title: item.title,
        pinned: item.pinned,
        folderId: item.folderId,
        updatedAt: item.updatedAt,
      }))}
      initialFolders={folders.map((folder) => ({ id: folder.id, name: folder.name }))}
    />
  );
}
