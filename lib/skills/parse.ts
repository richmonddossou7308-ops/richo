export type SkillDoc = { name: string; description: string; body: string };

export function parseSkill(markdown: string, fallbackName: string): SkillDoc {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const meta = match?.[1] ?? "";
  const body = (match?.[2] ?? markdown).trim();
  const name = field(meta, "name") || fallbackName;
  const description = field(meta, "description") || body.slice(0, 180);
  return { name: name.slice(0, 120), description: description.slice(0, 500), body: body.slice(0, 20_000) };
}

function field(meta: string, key: string) {
  const line = meta.split(/\r?\n/).find((item) => item.toLowerCase().startsWith(`${key}:`));
  return line?.slice(key.length + 1).trim().replace(/^["']|["']$/g, "") ?? "";
}

export function rankSkills(query: string, skills: Array<{ name: string; description: string; body: string }>) {
  const terms = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((term) => term.length > 2);
  return skills
    .map((skill) => {
      const hay = `${skill.name}\n${skill.description}\n${skill.body}`.toLowerCase();
      const score = terms.reduce((total, term) => total + (hay.includes(term) ? (skill.name.toLowerCase().includes(term) ? 3 : 1) : 0), 0);
      return { skill, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
}
