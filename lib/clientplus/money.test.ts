import { describe, expect, it } from "vitest";
import { formatFcfa, lineTotal } from "./money";

describe("fcfa", () => {
  it("additionne un panier", () => {
    expect(lineTotal([{ priceFcfa: 15000, quantity: 2 }, { priceFcfa: 500, quantity: 1 }])).toBe(30500);
    expect(formatFcfa(15000)).toContain("15");
    expect(formatFcfa(15000)).toContain("F");
  });
});
