import "server-only";

import path from "node:path";

/** Racine des fichiers écrits par Richo. Sur Vercel, seul /tmp est inscriptible. */
export function dataRoot(...parts: string[]) {
  return process.env.VERCEL
    ? path.join("/tmp", "richo-data", ...parts)
    : path.join(process.cwd(), "data", ...parts);
}
