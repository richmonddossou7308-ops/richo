import { addTask } from "@/lib/actions/app";
import { listJobs } from "@/lib/domain/data";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

function humanSchedule(cron: string) {
  const [minute, hour, , , dow] = cron.split(" ");
  const time = `${String(hour ?? "7").padStart(2, "0")}:${String(minute ?? "0").padStart(2, "0")}`;
  if (dow === "1-5") return `les jours de semaine à ${time}`;
  if (dow && dow !== "*") return `chaque semaine à ${time}`;
  return `chaque jour à ${time}`;
}

export default async function TasksPage() {
  const user = await requireUser();
  const jobs = await listJobs(user.id);
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Tâches</h1>
      <p className="text-muted">À l&apos;heure choisie, Richo prépare une conversation. Il ne l&apos;exécute que lorsque tu l&apos;ouvres.</p>
      <form action={addTask} className="glass space-y-2 rounded-[24px] p-4">
        <input name="label" required placeholder="Libellé" className="h-11 w-full rounded-2xl border border-black/10 px-3" />
        <div className="flex flex-wrap gap-2">
          <label className="text-sm">À quelle heure ?
            <input name="heure" type="time" required defaultValue="07:00" className="mt-1 block h-11 rounded-2xl border border-black/10 px-3" />
          </label>
          <label className="text-sm">À quelle fréquence ?
            <select name="frequence" defaultValue="quotidien" className="mt-1 block h-11 rounded-2xl border border-black/10 bg-white px-3">
              <option value="quotidien">Chaque jour</option>
              <option value="semaine">Les jours de semaine</option>
              <option value="hebdomadaire">Chaque semaine</option>
            </select>
          </label>
        </div>
        <textarea name="instruction" required placeholder="Ce que Richo doit préparer" className="min-h-24 w-full rounded-2xl border border-black/10 p-3" />
        <button className="btn-accent h-11 rounded-full px-4 text-sm" type="submit">Planifier</button>
      </form>
      <ul className="space-y-2">
        {jobs.map((job) => (
          <li key={job.id} className="glass rounded-[18px] p-4 text-sm">
            <strong>{job.label}</strong> · {humanSchedule(job.cron)}
            <p className="text-muted">{job.instruction}</p>
            <p className="text-xs text-muted">{job.last_run ? `Dernier passage ${job.last_run}` : "Pas encore passée"}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
