import { redact } from "../redact";

export const XINGCHI_MISSING_KEY_MESSAGE =
  "Non connecté : lancez npm run config:node (ou npm run config sous Windows), hors application, puis relancez npm run dev.";

export class XingchiError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "XingchiError";
    this.status = status;
  }
}

export function toPublicError(error: unknown): string {
  if (error instanceof XingchiError) return error.message;
  return "Une erreur interne est survenue.";
}

export function frenchHttpError(status: number, raw: string, extras: Array<string | undefined> = []): string {
  const detail = redact(raw, extras).replace(/\s+/g, " ").trim().slice(0, 240);
  if (status === 401) return "La clé Xingchi a été refusée. Vérifiez XINGCHI_API_KEY dans .env.local.";
  if (status === 403) return "Xingchi a refusé l'accès.";
  if (status === 404) return "Ce point d'accès n'existe pas chez Xingchi.";
  if (status === 429) return "Xingchi limite le débit. Richo réessaie dans un instant.";
  if (status >= 500) return "Xingchi est indisponible pour le moment.";
  if (status === 400) {
    return detail
      ? `Xingchi a refusé la requête. ${detail}`
      : "Xingchi a refusé la requête.";
  }
  return detail ? `La connexion à Xingchi a échoué. ${detail}` : "La connexion à Xingchi a échoué.";
}
