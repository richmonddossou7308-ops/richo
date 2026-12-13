import { getUpload } from "@/lib/db/repo";
import { readUpload } from "@/lib/files/store";
import { logServerError } from "@/lib/log";
import { apiUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return new Response("Connexion requise.", { status: 401 });
  const { id } = await context.params;
  try {
    const upload = await getUpload(user.id, id);
    if (!upload) return new Response("Fichier introuvable.", { status: 404 });
    const bytes = await readUpload(user.id, id);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": upload.mime,
        "Content-Disposition": `inline; filename="${encodeURIComponent(upload.filename)}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    logServerError("file", error);
    return new Response("Fichier introuvable.", { status: 404 });
  }
}
