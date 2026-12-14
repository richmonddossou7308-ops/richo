"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addMessage, createConversation } from "@/lib/db/repo";
import {
  addJob,
  addMcp,
  addProduct,
  addProspect,
  createShop,
  deleteMemory,
  setOrderStatus,
  setProspectStage,
} from "@/lib/domain/data";
import { importGithubSkills, importLocalSkills } from "@/lib/skills/import";
import { setSkillEnabled } from "@/lib/domain/data";
import { requireUser } from "@/lib/session";

export async function indexLocalSkills() {
  const user = await requireUser();
  await importLocalSkills(user.id);
  revalidatePath("/skills");
}

export async function indexGithubSkills(formData: FormData) {
  const user = await requireUser();
  const url = String(formData.get("url") ?? "");
  const offset = Number(formData.get("offset") ?? 0);
  await importGithubSkills(user.id, url, Number.isFinite(offset) ? offset : 0);
  revalidatePath("/skills");
}

export async function toggleSkill(formData: FormData) {
  const user = await requireUser();
  await setSkillEnabled(user.id, String(formData.get("id") ?? ""), formData.get("enabled") === "true");
  revalidatePath("/skills");
}

export async function removeMemory(formData: FormData) {
  const user = await requireUser();
  await deleteMemory(user.id, String(formData.get("id") ?? ""));
  revalidatePath("/memory");
}

export async function saveMemory(formData: FormData) {
  const user = await requireUser();
  const { addMemory } = await import("@/lib/domain/data");
  await addMemory(user.id, String(formData.get("kind") ?? "fait"), String(formData.get("content") ?? ""));
  revalidatePath("/memory");
}

export async function createShopAction(formData: FormData) {
  const user = await requireUser();
  await createShop(user.id, {
    name: String(formData.get("name") ?? ""),
    city: String(formData.get("city") ?? ""),
    whatsapp: String(formData.get("whatsapp") ?? ""),
    hours: String(formData.get("hours") ?? ""),
  });
  revalidatePath("/clientplus");
}

export async function addProductAction(formData: FormData) {
  const user = await requireUser();
  const { shopOwned } = await import("@/lib/domain/data");
  const shopId = String(formData.get("shopId") ?? "");
  if (!(await shopOwned(user.id, shopId))) return;
  await addProduct(shopId, {
    name: String(formData.get("name") ?? ""),
    priceFcfa: Number(formData.get("price") ?? 0),
    stock: Number(formData.get("stock") ?? 0),
    description: String(formData.get("description") ?? ""),
  });
  revalidatePath("/clientplus");
}

export async function addProspectAction(formData: FormData) {
  const user = await requireUser();
  const { shopOwned } = await import("@/lib/domain/data");
  const shopId = String(formData.get("shopId") ?? "");
  if (!(await shopOwned(user.id, shopId))) return;
  await addProspect(shopId, {
    name: String(formData.get("name") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    note: String(formData.get("note") ?? ""),
  });
  revalidatePath("/clientplus");
}

export async function moveProspect(formData: FormData) {
  const user = await requireUser();
  const { shopOwned } = await import("@/lib/domain/data");
  const shopId = String(formData.get("shopId") ?? "");
  if (!(await shopOwned(user.id, shopId))) return;
  await setProspectStage(shopId, String(formData.get("id") ?? ""), String(formData.get("stage") ?? "nouveau"));
  revalidatePath("/clientplus");
}

export async function moveOrder(formData: FormData) {
  const user = await requireUser();
  const { shopOwned } = await import("@/lib/domain/data");
  const shopId = String(formData.get("shopId") ?? "");
  if (!(await shopOwned(user.id, shopId))) return;
  await setOrderStatus(shopId, String(formData.get("id") ?? ""), String(formData.get("status") ?? "commandé"));
  revalidatePath("/clientplus");
}

export async function addTask(formData: FormData) {
  const user = await requireUser();
  const [hour = "7", minute = "0"] = String(formData.get("heure") ?? "07:00").split(":");
  const frequence = String(formData.get("frequence") ?? "quotidien");
  const dow = frequence === "semaine" ? "1-5" : frequence === "hebdomadaire" ? "1" : "*";
  await addJob(user.id, {
    label: String(formData.get("label") ?? ""),
    cron: `${Number(minute) || 0} ${Number(hour) || 0} * * ${dow}`,
    instruction: String(formData.get("instruction") ?? ""),
  });
  revalidatePath("/taches");
}

export async function addMcpServer(formData: FormData) {
  const user = await requireUser();
  const url = String(formData.get("url") ?? "");
  if (!url.startsWith("https://")) return;
  await addMcp(user.id, String(formData.get("name") ?? "MCP"), url);
  revalidatePath("/connecteurs");
}

export async function askLyrics(formData: FormData) {
  const user = await requireUser();
  const theme = String(formData.get("theme") ?? "").slice(0, 500);
  const style = String(formData.get("style") ?? "").slice(0, 120);
  const voice = String(formData.get("voice") ?? "").slice(0, 40);
  const id = await createConversation(user.id);
  await addMessage({
    conversationId: id,
    role: "user",
    content: `Écris des paroles complètes. Thème : ${theme}. Style : ${style}. Voix demandée : ${voice}. Si aucun audio n'est connecté, donne seulement les paroles et dis-le.`,
  });
  redirect(`/c/${id}`);
}
