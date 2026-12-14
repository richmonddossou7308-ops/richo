import { describe, expect, it } from "vitest";
import { cronMatches } from "./cron";

describe("cron", () => {
  it("reconnaît une minute précise", () => {
    const date = new Date(2026, 11, 14, 7, 5, 0);
    expect(cronMatches("5 7 * * *", date)).toBe(true);
    expect(cronMatches("0 7 * * *", date)).toBe(false);
    expect(cronMatches("tous les matins", date)).toBe(false);
  });
});
