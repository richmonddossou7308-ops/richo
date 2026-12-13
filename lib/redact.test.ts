import { describe, expect, it } from "vitest";
import { redact } from "./redact";

describe("redact", () => {
  it("masque une clé et un en-tête porteur", () => {
    const raw = "échec sk-abc123456789 avec Bearer super-token-value";
    const clean = redact(raw, ["super-token-value"]);
    expect(clean).not.toContain("sk-abc123456789");
    expect(clean).not.toContain("super-token-value");
    expect(clean).toContain("[secret]");
  });
});
