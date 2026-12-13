import { NextResponse } from "next/server";
import { createUpload } from "@/lib/db/repo";
import { sniffMime } from "@/lib/files/sniff";
import { saveUpload } from "@/lib/files/store";
import { logServerError } from "@/lib/log";
import { apiUser } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Aucun fichier reçu." }, { status: 400 });
  if (file.size > 12 * 1024 * 1024) {
    return NextResponse.json({ error: "Fichier trop lourd (12 Mo maximum)." }, { status: 400 });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffMime(bytes, file.type || "application/octet-stream");
  if (!mime) {
    return NextResponse.json(
      { error: "Format non accepté. Images, PDF, texte, Markdown, CSV ou JSON." },
      { status: 400 },
    );
  }
  try {
    const id = await createUpload({
      userId: user.id,
      filename: file.name.slice(0, 180) || "fichier",
      mime,
      size: bytes.byteLength,
    });
    await saveUpload(user.id, id, bytes);
    return NextResponse.json({ id, name: file.name, mime, size: bytes.byteLength });
  } catch (error) {
    logServerError("upload", error);
    return NextResponse.json({ error: "Le fichier n'a pas pu être enregistré." }, { status: 503 });
  }
}
