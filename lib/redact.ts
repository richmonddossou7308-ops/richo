const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{8,}/g,
  /Bearer\s+[A-Za-z0-9._~+/-]{8,}/gi,
  /x-openai-actor-authorization["']?\s*[:=]\s*["']?[^\s"']+/gi,
];

/** Retire clés, jetons et secrets explicites avant tout affichage ou journal. */
export function redact(input: string, extras: Array<string | undefined> = []): string {
  let out = input;
  for (const secret of extras) {
    if (secret && secret.length > 3) out = out.split(secret).join("[secret]");
  }
  for (const pattern of SECRET_PATTERNS) out = out.replace(pattern, "[secret]");
  return out;
}
