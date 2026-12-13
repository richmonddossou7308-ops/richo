import { NextResponse } from "next/server";
import { deleteUser } from "@/lib/db/repo";
import { deleteUserUploads } from "@/lib/files/store";
import { logServerError } from "@/lib/log";
import { apiUser } from "@/lib/session";

export async function DELETE() {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  try {
    await deleteUserUploads(user.id);
    await deleteUser(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError("account", error);
    return NextResponse.json({ error: "Le compte n'a pas pu être supprimé." }, { status: 503 });
  }
}
