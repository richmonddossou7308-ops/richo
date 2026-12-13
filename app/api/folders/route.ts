import { NextResponse } from "next/server";
import { z } from "zod";
import { createFolder } from "@/lib/db/repo";
import { logServerError } from "@/lib/log";
import { apiUser } from "@/lib/session";

const schema = z.object({ name: z.string().trim().min(1).max(60) });

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Donnez un nom de dossier." }, { status: 400 });
  try {
    const folder = await createFolder(user.id, parsed.data.name);
    return NextResponse.json(folder);
  } catch (error) {
    logServerError("folder", error);
    return NextResponse.json({ error: "Le dossier n'a pas pu être créé." }, { status: 503 });
  }
}
