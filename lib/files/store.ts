import "server-only";

import fs from "node:fs/promises";
import path from "node:path";
import { dataRoot } from "@/lib/data-root";

const MAX_BYTES = 12 * 1024 * 1024;

export function uploadRoot(userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error("Identifiant invalide.");
  return dataRoot("uploads", userId);
}

export async function saveUpload(userId: string, fileId: string, bytes: Uint8Array) {
  if (bytes.byteLength > MAX_BYTES) {
    throw new Error("Fichier trop lourd (12 Mo maximum).");
  }
  const dir = uploadRoot(userId);
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, fileId);
  await fs.writeFile(target, bytes);
  return target;
}

export async function readUpload(userId: string, fileId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(fileId)) throw new Error("Fichier introuvable.");
  const target = path.join(uploadRoot(userId), fileId);
  return fs.readFile(target);
}

export async function deleteUserUploads(userId: string) {
  await fs.rm(uploadRoot(userId), { recursive: true, force: true });
}
