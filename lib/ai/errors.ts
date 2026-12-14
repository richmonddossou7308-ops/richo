import { redact } from "../redact";

export const XINGCHI_MISSING_KEY_MESSAGE =
  "Richo est momentanément indisponible. Réessaie dans un instant.";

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
  void redact(raw, extras); // le détail brut ne sort jamais dans l'interface
  if (status === 401) return "Richo est momentanément indisponible. Réessaie dans un instant.";
  if (status === 403) return "Richo est momentanément indisponible. Réessaie dans un instant.";
  if (status === 404) return "Richo est momentanément indisponible. Réessaie dans un instant.";
  if (status === 429) return "Richo est très demandé. Réessaie dans un instant.";
  if (status >= 500) return "Richo est momentanément indisponible. Réessaie dans un instant.";
  if (status === 400) return "Richo n'a pas pu traiter cette demande. Réessaie autrement.";
  return "Richo est momentanément indisponible. Réessaie dans un instant.";
}
