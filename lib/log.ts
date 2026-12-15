import "server-only";
import { redact } from "./redact";

export function logServerError(scope: string, error: unknown) {
  const raw = error instanceof Error ? error.message : String(error);
  const extras = [
    process.env.XINGCHI_API_KEY,
    process.env.DATABASE_URL,
    process.env.AUTH_SECRET,
    process.env.NEXTAUTH_SECRET,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.XINGCHI_ACTOR_AUTHORIZATION,
    process.env.RICHO_FALLBACK_API_KEY,
    process.env.RICHO_FALLBACK2_API_KEY,
  ];
  console.error(`[${scope}]`, redact(raw, extras));
}
