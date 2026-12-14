import "server-only";

import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import type { ProbeReport, StoredAttachment, TokenUsage } from "../ai/types";
import { assertEffort } from "../ai/request";
import { getDb } from "./index";
import { conversations, folders, messages, providerProbes, uploads, userSettings, users } from "./schema";

function now() {
  return new Date().toISOString();
}

function likeTerm(value: string) {
  return `%${value.replace(/[%_]/g, "")}%`;
}

export async function createUser(input: { email: string; name: string; passwordHash: string }) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(users).values({
    id,
    email: input.email,
    name: input.name,
    passwordHash: input.passwordHash,
    createdAt: now(),
  });
  return id;
}

export async function findUserByEmail(email: string) {
  const db = await getDb();
  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return rows[0] ?? null;
}

export async function findUserById(id: string) {
  const db = await getDb();
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function upsertGoogleUser(email: string, name?: string | null, image?: string | null) {
  const existing = await findUserByEmail(email.toLowerCase());
  if (existing) return existing;
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(users).values({
    id,
    email: email.toLowerCase(),
    name: name ?? null,
    image: image ?? null,
    createdAt: now(),
  });
  return findUserById(id);
}

export async function deleteUser(userId: string) {
  const db = await getDb();
  await db.delete(users).where(eq(users.id, userId));
}

export async function createFolder(userId: string, name: string) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(folders).values({ id, userId, name, createdAt: now() });
  return { id, name };
}

export async function folderBelongs(userId: string, folderId: string) {
  const db = await getDb();
  const rows = await db
    .select({ id: folders.id })
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .limit(1);
  return Boolean(rows[0]);
}

export async function listFolders(userId: string) {
  const db = await getDb();
  return db.select().from(folders).where(eq(folders.userId, userId)).orderBy(desc(folders.createdAt));
}

export async function createConversation(userId: string) {
  const db = await getDb();
  const id = crypto.randomUUID();
  const stamp = now();
  await db.insert(conversations).values({
    id,
    userId,
    title: "Nouvelle conversation",
    pinned: false,
    createdAt: stamp,
    updatedAt: stamp,
  });
  return id;
}

export async function listConversations(userId: string, query?: string) {
  const db = await getDb();
  const owner = eq(conversations.userId, userId);
  const term = query?.trim() ? likeTerm(query.trim()) : null;
  const search = term
    ? or(
        ilike(conversations.title, term),
        sql`exists (select 1 from messages m where m.conversation_id = ${conversations.id} and m.content ilike ${term})`,
      )
    : undefined;
  return db
    .select()
    .from(conversations)
    .where(search ? and(owner, search) : owner)
    .orderBy(desc(conversations.pinned), desc(conversations.updatedAt))
    .limit(100);
}

export async function getConversation(userId: string, id: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function updateConversation(
  userId: string,
  id: string,
  patch: { title?: string; pinned?: boolean; folderId?: string | null },
) {
  const db = await getDb();
  await db
    .update(conversations)
    .set({ ...patch, updatedAt: now() })
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
}

export async function deleteConversation(userId: string, id: string) {
  const db = await getDb();
  await db.delete(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
}

export async function addMessage(input: {
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  attachments?: StoredAttachment[];
  usage?: TokenUsage | null;
}) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(messages).values({
    id,
    conversationId: input.conversationId,
    role: input.role,
    content: input.content,
    attachments: JSON.stringify(input.attachments ?? []),
    usage: input.usage ? JSON.stringify(input.usage) : null,
    createdAt: now(),
  });
  await db.update(conversations).set({ updatedAt: now() }).where(eq(conversations.id, input.conversationId));
  return id;
}

export async function listMessages(conversationId: string) {
  const db = await getDb();
  const rows = await db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt);
  return rows.map((row) => {
    const stored = parseAttachments(row.attachments);
    const usage = parseUsage(row.usage);
    return {
      id: row.id,
      role: row.role === "assistant" ? ("assistant" as const) : ("user" as const),
      content: row.content,
      attachments: stored.map((item) => ({
        id: item.id,
        name: item.name,
        mime: item.mime,
        size: item.size,
      })),
      stored,
      usage,
      createdAt: row.createdAt,
    };
  });
}

export async function lastMessageRole(conversationId: string) {
  const db = await getDb();
  const rows = await db
    .select({ role: messages.role })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.createdAt))
    .limit(1);
  return rows[0]?.role ?? null;
}

function parseAttachments(raw: string): StoredAttachment[] {
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is StoredAttachment => {
      if (!item || typeof item !== "object") return false;
      const row = item as StoredAttachment;
      return typeof row.id === "string" && typeof row.name === "string";
    });
  } catch {
    return [];
  }
}

function parseUsage(raw: string | null): TokenUsage | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as TokenUsage;
    if (typeof value.inputTokens !== "number") return null;
    return value;
  } catch {
    return null;
  }
}

export async function maybeTitle(conversationId: string, content: string) {
  const db = await getDb();
  const rows = await db.select({ title: conversations.title }).from(conversations).where(eq(conversations.id, conversationId)).limit(1);
  if (rows[0]?.title !== "Nouvelle conversation") return;
  const title = content.replace(/\s+/g, " ").trim().slice(0, 72) || "Nouvelle conversation";
  await db.update(conversations).set({ title }).where(eq(conversations.id, conversationId));
}

export async function getSettings(userId: string) {
  const db = await getDb();
  const rows = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1);
  return (
    rows[0] ?? {
      userId,
      model: null,
      maxOutputTokens: 4096,
      reasoningEffort: "medium",
      temperature: null,
    }
  );
}

export async function saveSettings(
  userId: string,
  input: { model: string | null; maxOutputTokens: number; reasoningEffort: string; temperature: number | null },
) {
  const effort = assertEffort(input.reasoningEffort);
  const db = await getDb();
  const temperature = input.temperature === null ? null : String(input.temperature);
  const existing = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1);
  if (existing[0]) {
    await db
      .update(userSettings)
      .set({
        model: input.model,
        maxOutputTokens: input.maxOutputTokens,
        reasoningEffort: effort,
        temperature,
      })
      .where(eq(userSettings.userId, userId));
  } else {
    await db.insert(userSettings).values({
      userId,
      model: input.model,
      maxOutputTokens: input.maxOutputTokens,
      reasoningEffort: effort,
      temperature,
    });
  }
}

export async function getProbe(): Promise<ProbeReport | null> {
  const db = await getDb();
  const rows = await db.select().from(providerProbes).where(eq(providerProbes.id, "xingchi")).limit(1);
  if (!rows[0]) return null;
  try {
    return JSON.parse(rows[0].payload) as ProbeReport;
  } catch {
    return null;
  }
}

export async function saveProbe(report: ProbeReport) {
  const db = await getDb();
  const payload = JSON.stringify(report);
  const updatedAt = now();
  const existing = await db.select().from(providerProbes).where(eq(providerProbes.id, "xingchi")).limit(1);
  if (existing[0]) {
    await db.update(providerProbes).set({ payload, updatedAt }).where(eq(providerProbes.id, "xingchi"));
  } else {
    await db.insert(providerProbes).values({ id: "xingchi", payload, updatedAt });
  }
}

export async function usageTotals(userId: string): Promise<TokenUsage> {
  const db = await getDb();
  const rows = await db.execute(sql`
    select
      coalesce(sum((m.usage::json->>'inputTokens')::int), 0) as input_tokens,
      coalesce(sum((m.usage::json->>'outputTokens')::int), 0) as output_tokens
    from messages m
    join conversations c on c.id = m.conversation_id
    where c.user_id = ${userId} and m.usage is not null
  `);
  const row = firstRow<{ input_tokens?: number | string | null; output_tokens?: number | string | null }>(rows);
  const inputTokens = Number(row?.input_tokens ?? 0);
  const outputTokens = Number(row?.output_tokens ?? 0);
  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
}

export async function pingDatabase() {
  const db = await getDb();
  await db.execute(sql`select 1 as ok`);
}

function firstRow<T>(result: unknown): T | null {
  if (result && typeof result === "object" && "rows" in result) {
    const rows = (result as { rows: T[] }).rows;
    return rows[0] ?? null;
  }
  if (Array.isArray(result)) return (result[0] as T | undefined) ?? null;
  return null;
}

export async function createUpload(input: { userId: string; filename: string; mime: string; size: number }) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(uploads).values({ ...input, id, createdAt: now() });
  return id;
}

export async function getUpload(userId: string, id: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(uploads)
    .where(and(eq(uploads.id, id), eq(uploads.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function listUploads(userId: string, ids: string[]) {
  if (ids.length === 0) return [];
  const db = await getDb();
  const rows = await db.select().from(uploads).where(eq(uploads.userId, userId));
  const wanted = new Set(ids);
  return rows.filter((row) => wanted.has(row.id));
}

export async function ensureSessionUser(input: { id: string; email: string; name: string }) {
  // Sur un déploiement à base temporaire, la session peut survivre à la
  // base : on recrée la ligne utilisateur pour que les clés étrangères
  // (conversations, fichiers…) ne bloquent pas l'usage.
  const db = await getDb();
  await db
    .insert(users)
    .values({
      id: input.id,
      email: input.email || `${input.id}@richo.local`,
      name: input.name || null,
      passwordHash: null,
      createdAt: now(),
    })
    .onConflictDoNothing();
}
