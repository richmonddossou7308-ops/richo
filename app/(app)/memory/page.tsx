import { removeMemory, saveMemory } from "@/lib/actions/app";
import { listMemory } from "@/lib/domain/data";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function MemoryPage() {
  const user = await requireUser();
  const rows = await listMemory(user.id);
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Mémoire</h1>
      <form action={saveMemory} className="glass space-y-3 rounded-[24px] p-4">
        <input name="kind" placeholder="fait, préférence, projet, personne" className="h-11 w-full rounded-2xl border border-black/10 px-3" />
        <textarea name="content" required className="min-h-24 w-full rounded-2xl border border-black/10 p-3" />
        <button className="btn-accent h-11 rounded-full px-4 text-sm" type="submit">Enregistrer</button>
      </form>
      {rows.length === 0 ? <p className="text-muted">Richo n&apos;a encore rien enregistré.</p> : null}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.id} className="glass rounded-[20px] p-4">
            <p className="text-xs uppercase text-muted">{row.kind}</p>
            <p className="mt-1">{row.content}</p>
            <form action={removeMemory}>
              <input type="hidden" name="id" value={row.id} />
              <button className="mt-2 text-sm text-red-700" type="submit">Supprimer</button>
            </form>
          </li>
        ))}
      </ul>
    </main>
  );
}
