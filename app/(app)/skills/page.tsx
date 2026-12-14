import { indexGithubSkills, indexLocalSkills, toggleSkill } from "@/lib/actions/app";
import { listSkills, skillCount } from "@/lib/domain/data";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SkillsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const { q } = await searchParams;
  const [rows, total] = await Promise.all([listSkills(user.id, q ?? ""), skillCount(user.id)]);
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Skills</h1>
      <p className="text-muted">{total} skill(s) indexée(s). La recherche est en plein texte. Les embeddings vectoriels ne sont pas connectés.</p>
      <div className="flex flex-wrap gap-2">
        <form action={indexLocalSkills}><button className="btn-accent h-11 rounded-full px-4 text-sm" type="submit">Indexer le dossier skills</button></form>
      </div>
      <form action={indexGithubSkills} className="glass flex flex-wrap gap-2 rounded-[24px] p-4">
        <input name="url" placeholder="https://github.com/org/depot" className="h-11 min-w-0 flex-1 rounded-2xl border border-black/10 px-3" />
        <input name="offset" type="number" defaultValue={0} className="h-11 w-24 rounded-2xl border border-black/10 px-3" />
        <button className="h-11 rounded-full border border-black/10 px-4 text-sm" type="submit">Importer 40</button>
      </form>
      <form className="flex gap-2">
        <input name="q" defaultValue={q ?? ""} placeholder="Rechercher" className="h-11 flex-1 rounded-full border border-black/10 px-4" />
        <button className="h-11 rounded-full border border-black/10 px-4 text-sm" type="submit">Chercher</button>
      </form>
      <ul className="space-y-3">
        {rows.map((skill) => (
          <li key={skill.id} className="glass rounded-[20px] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-medium">{skill.name}</h2>
                <p className="text-sm text-muted">{skill.description}</p>
                <p className="mt-1 text-xs text-muted">Utilisée {skill.uses} fois</p>
              </div>
              <form action={toggleSkill}>
                <input type="hidden" name="id" value={skill.id} />
                <input type="hidden" name="enabled" value={skill.enabled ? "false" : "true"} />
                <button className="text-sm" type="submit">{skill.enabled ? "Désactiver" : "Activer"}</button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
