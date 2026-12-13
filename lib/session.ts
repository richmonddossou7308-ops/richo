import "server-only";

import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "./auth";

export async function apiUser() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return null;
  return {
    id,
    email: session.user?.email ?? "",
    name: session.user?.name ?? "",
  };
}

export async function requireUser() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) redirect("/login");
  return {
    id,
    email: session.user.email ?? "",
    name: session.user.name ?? "",
  };
}
