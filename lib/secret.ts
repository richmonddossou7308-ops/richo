const DEV_SECRET = "dev-only-not-for-production";

/** Secret de session. En production, l'absence du secret arrête le serveur. */
export function authSecret(): string {
  const value = process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim();
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET manquant.");
  }
  return DEV_SECRET;
}

export function usingDevAuthSecret(): boolean {
  return !process.env.AUTH_SECRET?.trim() && !process.env.NEXTAUTH_SECRET?.trim() && process.env.NODE_ENV !== "production";
}
