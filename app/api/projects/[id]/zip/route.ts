import JSZip from "jszip";
import { projectOwned } from "@/lib/domain/data";
import { listProjectFiles, readProjectFile } from "@/lib/projects/files";
import { apiUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return new Response("Connexion requise.", { status: 401 });
  const { id } = await context.params;
  const owned = await projectOwned(user.id, id);
  if (!owned) return new Response("Projet introuvable.", { status: 404 });
  const zip = new JSZip();
  for (const relative of await listProjectFiles(user.id, id)) {
    const bytes = await readProjectFile(user.id, id, relative);
    zip.file(relative, bytes);
  }
  const archive = await zip.generateAsync({ type: "uint8array" });
  return new Response(new Uint8Array(archive), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${owned.name.replace(/[^\w\-]+/g, "") || "site"}.zip"`,
    },
  });
}
