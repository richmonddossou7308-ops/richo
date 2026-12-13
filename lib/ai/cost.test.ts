import { describe, expect, it } from "vitest";
import { estimateUsd } from "./cost";

const usage = { inputTokens: 1_000_000, outputTokens: 1_000_000, totalTokens: 2_000_000 };

describe("estimateUsd", () => {
  it("ne invente pas un prix quand le tarif est absent", () => {
    const result = estimateUsd(usage, "", "");
    expect(result.usd).toBeNull();
  });

  it("calcule avec les tarifs fournis", () => {
    expect(estimateUsd(usage, "2", "8").usd).toBe(10);
  });
});
