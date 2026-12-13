import { describe, expect, it } from "vitest";
import { sniffMime } from "./sniff";

describe("sniffMime", () => {
  it("reconnaît un PNG et refuse un binaire présenté comme du texte", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(sniffMime(png, "text/plain")).toBe("image/png");
    expect(sniffMime(new Uint8Array([0x00, 0x01]), "text/plain")).toBeNull();
  });
});
