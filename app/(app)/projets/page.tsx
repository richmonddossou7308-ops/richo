import Link from "next/link";
import { listProjects } from "@/lib/domain/data";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const user = await requireUser();
  const projects = await listProjects(user.id);
  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Projets</h1>
      <p className="text-muted">Les sites sont des fichiers écrits par Richo. Le terminal Docker est non connecté : rien n&apos;est exécuté sur la machine.</p>
      {projects.length === 0 ? <p>Aucun projet. Demande un site dans la conversation.</p> : null}
      <ul className="space-y-2">
        {projects.map((project) => (
          <li key={project.id}><Link className="glass block rounded-[18px] p-4" href={`/projets/${project.id}`}>{project.name}</Link></li>
        ))}
      </ul>
    </main>
  );
}
