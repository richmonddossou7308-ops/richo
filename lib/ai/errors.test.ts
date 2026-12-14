import { describe, expect, it } from "vitest";
import { frenchHttpError } from "./errors";

describe("frenchHttpError", () => {
  it("n'affiche pas la clé renvoyée par erreur dans le corps", () => {
    const message = frenchHttpError(400, "invalid sk-live-abcdef123456", ["sk-live-abcdef123456"]);
    expect(message).not.toContain("sk-live");
    expect(message).toContain("Richo");
    expect(message).not.toContain("Xingchi");
  });
});
