type Bucket = { count: number; reset: number };

const buckets = new Map<string, Bucket>();

/** true si l'appel est encore autorisé dans la fenêtre. */
export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  if (buckets.size > 5000) {
    for (const [name, bucket] of buckets) {
      if (bucket.reset < now) buckets.delete(name);
    }
  }
  const current = buckets.get(key);
  if (!current || current.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}
