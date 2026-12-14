import "server-only";

import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot } from "@/lib/data-root";

export function projectRoot(userId: string, projectId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !/^[0-9a-f-]{36}$/i.test(projectId)) throw new Error("Projet introuvable.");
  return dataRoot("projects", userId, projectId);
}

export function safePath(root: string, relative: string) {
  const cleaned = relative.replaceAll("\\", "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("..")) throw new Error("Chemin refusé.");
  const target = path.resolve(root, cleaned);
  if (!target.startsWith(path.resolve(root))) throw new Error("Chemin refusé.");
  return target;
}

export async function writeProjectFile(userId: string, projectId: string, relative: string, content: string) {
  const root = projectRoot(userId, projectId);
  const target = safePath(root, relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, content, "utf8");
  return relative.replaceAll("\\", "/");
}

export async function readProjectFile(userId: string, projectId: string, relative: string) {
  const target = safePath(projectRoot(userId, projectId), relative);
  return fs.readFile(target);
}

export async function listProjectFiles(userId: string, projectId: string) {
  const root = projectRoot(userId, projectId);
  const found: string[] = [];
  async function walk(dir: string) {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else found.push(path.relative(root, full).replaceAll("\\", "/"));
    }
  }
  await walk(root);
  return found.sort();
}
