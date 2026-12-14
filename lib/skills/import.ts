import "server-only";

import fs from "node:fs/promises";
import path from "node:path";
import { upsertSkill } from "@/lib/domain/data";
import { parseSkill } from "./parse";

export async function importLocalSkills(userId: string) {
  const root = path.join(process.cwd(), "skills");
  const files = await walk(root);
  let count = 0;
  for (const file of files) {
    if (path.basename(file) !== "SKILL.md") continue;
    const markdown = await fs.readFile(file, "utf8");
    const skill = parseSkill(markdown, path.basename(path.dirname(file)));
    await upsertSkill(userId, { ...skill, source: path.relative(root, file) });
    count += 1;
  }
  return count;
}

async function walk(dir: string, found: string[] = []): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (found.length > 20_000) break;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, found);
    else found.push(full);
  }
  return found;
}

export async function importGithubSkills(userId: string, repoUrl: string, offset: number) {
  const match = repoUrl.match(/github\.com\/([^/\s]+)\/([^/\s]+)/);
  if (!match) throw new Error("URL GitHub invalide.");
  const owner = match[1];
  const repo = match[2]?.replace(/\.git$/, "");
  const treeResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/HEAD?recursive=1`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "Richo" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!treeResponse.ok) throw new Error(`GitHub a répondu ${treeResponse.status}.`);
  const tree = (await treeResponse.json()) as { tree?: Array<{ path?: string }> };
  const paths = (tree.tree ?? []).map((item) => item.path ?? "").filter((item) => item.endsWith("SKILL.md"));
  const slice = paths.slice(offset, offset + 40);
  for (const item of slice) {
    const raw = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/HEAD/${item}`, { signal: AbortSignal.timeout(15_000) });
    if (!raw.ok) continue;
    const skill = parseSkill(await raw.text(), path.posix.basename(path.posix.dirname(item)));
    await upsertSkill(userId, { ...skill, source: `github:${owner}/${repo}/${item}` });
  }
  return { imported: slice.length, total: paths.length, next: offset + slice.length };
}
