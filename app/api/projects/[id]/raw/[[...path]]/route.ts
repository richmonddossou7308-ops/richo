import { projectOwned } from "@/lib/domain/data";
import { readProjectFile } from "@/lib/projects/files";
import { apiUser } from "@/lib/session";

export const runtime = "nodejs";

const types: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  svg: "image/svg+xml",
  json: "application/json",
  txt: "text/plain; charset=utf-8",
};

export async function GET(_request: Request, context: { params: Promise<{ id: string; path?: string[] }> }) {
  const user = await apiUser();
  if (!user) return new Response("Connexion requise.", { status: 401 });
  const { id, path: parts } = await context.params;
  const owned = await projectOwned(user.id, id);
  if (!owned) return new Response("Projet introuvable.", { status: 404 });
  const relative = parts?.join("/") || "index.html";
  try {
    const bytes = await readProjectFile(user.id, id, relative);
    const ext = relative.split(".").pop() ?? "";
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": types[ext] ?? "application/octet-stream" } });
  } catch {
    return new Response("Fichier introuvable.", { status: 404 });
  }
}
