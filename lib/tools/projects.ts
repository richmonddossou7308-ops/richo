import "server-only";

import { createProject, projectOwned } from "@/lib/domain/data";
import { writeProjectFile } from "@/lib/projects/files";

export async function createSite(userId: string, name: string) {
  const id = await createProject(userId, name);
  const safe = name.replace(/[<>&]/g, "");
  await writeProjectFile(
    userId,
    id,
    "index.html",
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe}</title><link rel="stylesheet" href="style.css"></head><body><main><h1>${safe}</h1><p>Première version.</p></main></body></html>`,
  );
  await writeProjectFile(userId, id, "style.css", "body{margin:0;font-family:sans-serif;background:#FFFCF7;color:#2B2118}main{max-width:720px;margin:10vh auto;padding:24px}");
  return `Projet créé : ${id}. Aperçu : /projets/${id}`;
}

export async function writeSiteFile(userId: string, projectId: string, relative: string, content: string) {
  const owned = await projectOwned(userId, projectId);
  if (!owned) return "Projet introuvable.";
  await writeProjectFile(userId, projectId, relative, content);
  return `Fichier écrit : ${relative}. Aperçu : /projets/${projectId}`;
}
