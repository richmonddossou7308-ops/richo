import Link from "next/link";
import { notFound } from "next/navigation";
import { projectOwned } from "@/lib/domain/data";
import { listProjectFiles } from "@/lib/projects/files";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const project = await projectOwned(user.id, id);
  if (!project) notFound();
  const files = await listProjectFiles(user.id, id);
  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">{project.name}</h1>
        <a className="btn-accent inline-flex h-11 items-center rounded-full px-4 text-sm" href={`/api/projects/${id}/zip`}>Télécharger le ZIP</a>
      </div>
      <ul className="flex flex-wrap gap-2 text-sm">
        {files.map((file) => <li key={file}><Link href={`/api/projects/${id}/raw/${file}`}>{file}</Link></li>)}
      </ul>
      <iframe title="Aperçu" className="h-[70vh] w-full rounded-[24px] border border-black/10 bg-white" src={`/api/projects/${id}/raw/index.html`} />
    </main>
  );
}
