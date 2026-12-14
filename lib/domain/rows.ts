export function rowsOf<T>(result: unknown): T[] {
  if (result && typeof result === "object" && "rows" in result) {
    const rows = (result as { rows: T[] }).rows;
    return Array.isArray(rows) ? rows : [];
  }
  return Array.isArray(result) ? (result as T[]) : [];
}
