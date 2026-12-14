import { describe, expect, it } from "vitest";
import { assertPublicHttpUrl, isPrivateIp } from "./url";

describe("adresses", () => {
  it("bloque les réseaux privés", () => {
    expect(isPrivateIp("127.0.0.1")).toBe(true);
    expect(isPrivateIp("10.1.2.3")).toBe(true);
    expect(isPrivateIp("192.168.1.4")).toBe(true);
    expect(isPrivateIp("8.8.8.8")).toBe(false);
  });

  it("refuse un lien local", () => {
    expect(() => assertPublicHttpUrl("http://localhost/admin")).toThrow(/locale/);
    expect(() => assertPublicHttpUrl("file:///c:/secret")).toThrow(/http/);
  });
});
