import { describe, expect, it } from "vitest";
import { parseSkill, rankSkills } from "./parse";

describe("skills", () => {
  it("lit le frontmatter", () => {
    const skill = parseSkill("---\nname: Boulangerie\ndescription: Quand on crée un site de boulangerie\n---\nFais un site simple.", "x");
    expect(skill.name).toBe("Boulangerie");
    expect(skill.body).toContain("site simple");
  });

  it("classe sans tout charger au hasard", () => {
    const ranked = rankSkills("site boulangerie", [
      { name: "Comptable", description: "factures", body: "tva" },
      { name: "Boulangerie", description: "vitrine", body: "pain" },
    ]);
    expect(ranked[0]?.skill.name).toBe("Boulangerie");
    expect(ranked).toHaveLength(1);
  });
});
