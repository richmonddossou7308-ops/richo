import { describe, expect, it } from "vitest";
import { rateLimit } from "./rate-limit";

describe("rateLimit", () => {
  it("bloque au-delà de la limite dans la même fenêtre", () => {
    const key = `test-${Math.random()}`;
    expect(rateLimit(key, 2, 10_000, 1_000)).toBe(true);
    expect(rateLimit(key, 2, 10_000, 1_100)).toBe(true);
    expect(rateLimit(key, 2, 10_000, 1_200)).toBe(false);
    expect(rateLimit(key, 2, 10_000, 20_000)).toBe(true);
  });
});
