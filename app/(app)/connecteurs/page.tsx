import { addMcpServer } from "@/lib/actions/app";
import { listMcp } from "@/lib/domain/data";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const names = ["Gmail", "Calendar", "Drive", "GitHub", "Notion", "Instagram", "Facebook", "TikTok", "WhatsApp"];

export default async function ConnectorsPage() {
  const user = await requireUser();
  const servers = await listMcp(user.id);
  const google = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Connecteurs</h1>
      <ul className="space-y-2">
        <li className="glass rounded-[18px] p-4 text-sm">Google connexion — {google ? "configuré pour l'inscription." : "Non connecté."}</li>
        {names.map((name) => <li key={name} className="glass rounded-[18px] p-4 text-sm">{name} — Non connecté. Aucun jeton n&apos;est stocké.</li>)}
      </ul>
      <form action={addMcpServer} className="glass space-y-2 rounded-[24px] p-4">
        <h2 className="font-medium">Serveur MCP HTTPS</h2>
        <input name="name" placeholder="Nom" className="h-11 w-full rounded-2xl border border-black/10 px-3" />
        <input name="url" required placeholder="https://exemple.com/mcp" className="h-11 w-full rounded-2xl border border-black/10 px-3" />
        <button className="btn-accent h-11 rounded-full px-4 text-sm" type="submit">Enregistrer</button>
      </form>
      <ul className="space-y-2 text-sm">
        {servers.map((server) => <li key={server.id}>{server.name} — {server.url}</li>)}
      </ul>
    </main>
  );
}
