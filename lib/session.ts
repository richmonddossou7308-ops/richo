import "server-only";

import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "./auth";
import { ensureSessionUser } from "./db/repo";

export async function apiUser() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return null;
  const user = {
    id,
    email: session.user?.email ?? "",
    name: session.user?.name ?? "",
  };
  await ensureSessionUser(user).catch(() => undefined);
  return user;
}

export async function requireUser() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) redirect("/login");
  const user = {
    id,
    email: session.user.email ?? "",
    name: session.user.name ?? "",
  };
  await ensureSessionUser(user).catch(() => undefined);
  return user;
}
