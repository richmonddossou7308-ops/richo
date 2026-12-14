import { addTask } from "@/lib/actions/app";
import { listJobs } from "@/lib/domain/data";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const user = await requireUser();
  const jobs = await listJobs(user.id);
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Tâches</h1>
      <p className="text-muted">Format cron à cinq champs, heure du serveur. Exemple : 5 7 * * * pour 7 h 05. À l&apos;heure dite, Richo prépare une conversation. Il ne l&apos;exécute que lorsque tu l&apos;ouvres.</p>
      <form action={addTask} className="glass space-y-2 rounded-[24px] p-4">
        <input name="label" required placeholder="Libellé" className="h-11 w-full rounded-2xl border border-black/10 px-3" />
        <input name="cron" required placeholder="5 7 * * *" className="h-11 w-full rounded-2xl border border-black/10 px-3" />
        <textarea name="instruction" required placeholder="Ce que Richo doit préparer" className="min-h-24 w-full rounded-2xl border border-black/10 p-3" />
        <button className="btn-accent h-11 rounded-full px-4 text-sm" type="submit">Planifier</button>
      </form>
      <ul className="space-y-2">
        {jobs.map((job) => (
          <li key={job.id} className="glass rounded-[18px] p-4 text-sm">
            <strong>{job.label}</strong> · {job.cron}
            <p className="text-muted">{job.instruction}</p>
            <p className="text-xs text-muted">{job.last_run ? `Dernier passage ${job.last_run}` : "Pas encore passée"}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
