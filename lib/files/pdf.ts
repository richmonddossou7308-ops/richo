import "server-only";

type UnpdfModule = {
  getDocumentProxy: (data: Uint8Array) => Promise<unknown>;
  extractText: (doc: unknown, opts: { mergePages: boolean }) => Promise<{ text?: string | string[] }>;
};

/** Extrait le texte d'un PDF. Retourne null si le fichier est un scan ou si la librairie échoue. */
export async function extractPdfText(bytes: Uint8Array): Promise<string | null> {
  try {
    const unpdf = (await import("unpdf")) as unknown as UnpdfModule;
    const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const pdf = await unpdf.getDocumentProxy(new Uint8Array(copy));
    const result = await unpdf.extractText(pdf, { mergePages: true });
    const text = Array.isArray(result.text) ? result.text.join("\n") : (result.text ?? "");
    const cleaned = text.replace(/\u0000/g, "").trim();
    if (!cleaned) return null;
    return cleaned.length > 80_000 ? `${cleaned.slice(0, 80_000)}\n\n[Texte tronqué à 80 000 caractères.]` : cleaned;
  } catch {
    return null;
  }
}
