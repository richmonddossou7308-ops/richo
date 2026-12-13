import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createUser, findUserByEmail } from "@/lib/db/repo";
import { logServerError } from "@/lib/log";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(200),
  password: z.string().min(8).max(200),
});

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimit(`register:${ip}`, 8, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Trop d'inscriptions depuis cette adresse. Réessayez plus tard." }, { status: 429 });
  }
  const body: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Indiquez un nom, un e-mail valide et un mot de passe d'au moins 8 caractères." },
      { status: 400 },
    );
  }
  const email = parsed.data.email.toLowerCase();
  try {
    const existing = await findUserByEmail(email);
    if (existing) {
      return NextResponse.json({ error: "Un compte existe déjà avec cet e-mail. Connectez-vous." }, { status: 409 });
    }
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    await createUser({ email, name: parsed.data.name, passwordHash });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError("register", error);
    return NextResponse.json({ error: "Le compte n'a pas pu être créé." }, { status: 503 });
  }
}
