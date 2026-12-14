import { NextResponse } from "next/server";
import { z } from "zod";
import { decide } from "@/lib/agent/approval";
import { apiUser } from "@/lib/session";

const schema = z.object({
  id: z.string().uuid(),
  decision: z.enum(["allow", "deny", "always"]),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Décision invalide." }, { status: 400 });
  const ok = decide(parsed.data.id, parsed.data.decision);
  if (!ok) return NextResponse.json({ error: "Cette approbation n'est plus en attente." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
