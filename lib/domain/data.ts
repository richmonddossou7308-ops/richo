import "server-only";

import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { cronMatches } from "@/lib/scheduler/cron";
import { rowsOf } from "./rows";

function now() {
  return new Date().toISOString();
}

export async function addMemory(userId: string, kind: string, content: string) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.execute(sql`insert into memories (id, user_id, kind, content, created_at) values (${id}, ${userId}, ${kind}, ${content}, ${now()})`);
  return id;
}

export async function searchMemory(userId: string, query: string) {
  const db = await getDb();
  const term = `%${query.replace(/[%_]/g, "")}%`;
  const result = await db.execute(sql`
    select id, kind, content, created_at from memories
    where user_id = ${userId} and (content ilike ${term} or kind ilike ${term})
    order by created_at desc limit 12
  `);
  return rowsOf<{ id: string; kind: string; content: string; created_at: string }>(result);
}

export async function listMemory(userId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id, kind, content, created_at from memories where user_id = ${userId} order by created_at desc limit 200`);
  return rowsOf<{ id: string; kind: string; content: string; created_at: string }>(result);
}

export async function deleteMemory(userId: string, id: string) {
  const db = await getDb();
  await db.execute(sql`delete from memories where id = ${id} and user_id = ${userId}`);
}

export async function listSkills(userId: string, query = "") {
  const db = await getDb();
  if (!query.trim()) {
    const result = await db.execute(sql`select id, name, description, enabled, uses from skills where user_id = ${userId} order by name limit 300`);
    return rowsOf<{ id: string; name: string; description: string; enabled: boolean; uses: number }>(result);
  }
  const term = `%${query.replace(/[%_]/g, "")}%`;
  const result = await db.execute(sql`
    select id, name, description, enabled, uses from skills
    where user_id = ${userId} and (name ilike ${term} or description ilike ${term})
    order by name limit 80
  `);
  return rowsOf<{ id: string; name: string; description: string; enabled: boolean; uses: number }>(result);
}

export async function skillBodies(userId: string, names: string[]) {
  if (names.length === 0) return [];
  const db = await getDb();
  const result = await db.execute(sql`select name, description, body from skills where user_id = ${userId} and enabled = true`);
  const rows = rowsOf<{ name: string; description: string; body: string }>(result);
  const wanted = new Set(names);
  return rows.filter((row) => wanted.has(row.name));
}

export async function enabledSkillDocs(userId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select name, description, body from skills where user_id = ${userId} and enabled = true`);
  return rowsOf<{ name: string; description: string; body: string }>(result);
}

export async function upsertSkill(userId: string, skill: { name: string; description: string; body: string; source: string }) {
  const db = await getDb();
  const existing = await db.execute(sql`select id from skills where user_id = ${userId} and source = ${skill.source} limit 1`);
  const row = rowsOf<{ id: string }>(existing)[0];
  if (row) {
    await db.execute(sql`update skills set name = ${skill.name}, description = ${skill.description}, body = ${skill.body} where id = ${row.id}`);
    return row.id;
  }
  const id = crypto.randomUUID();
  await db.execute(sql`
    insert into skills (id, user_id, name, description, body, source, enabled, uses)
    values (${id}, ${userId}, ${skill.name}, ${skill.description}, ${skill.body}, ${skill.source}, true, 0)
  `);
  return id;
}

export async function setSkillEnabled(userId: string, id: string, enabled: boolean) {
  const db = await getDb();
  await db.execute(sql`update skills set enabled = ${enabled} where id = ${id} and user_id = ${userId}`);
}

export async function markSkillUse(userId: string, name: string) {
  const db = await getDb();
  await db.execute(sql`update skills set uses = uses + 1 where user_id = ${userId} and name = ${name}`);
}

export async function skillCount(userId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select count(*)::int as total from skills where user_id = ${userId}`);
  return Number(rowsOf<{ total: number }>(result)[0]?.total ?? 0);
}

export async function allowAction(userId: string, action: string) {
  const db = await getDb();
  await db.execute(sql`insert into approval_rules (user_id, action) values (${userId}, ${action}) on conflict (user_id, action) do nothing`);
}

export async function actionAllowed(userId: string, action: string) {
  const db = await getDb();
  const result = await db.execute(sql`select action from approval_rules where user_id = ${userId} and action = ${action} limit 1`);
  return rowsOf(result).length > 0;
}

export async function audit(userId: string, action: string, detail: string) {
  const db = await getDb();
  await db.execute(sql`insert into audit_log (id, user_id, action, detail, created_at) values (${crypto.randomUUID()}, ${userId}, ${action}, ${detail.slice(0, 500)}, ${now()})`);
}

export async function listAudit(userId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select action, detail, created_at from audit_log where user_id = ${userId} order by created_at desc limit 40`);
  return rowsOf<{ action: string; detail: string; created_at: string }>(result);
}

export async function createProject(userId: string, name: string) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.execute(sql`insert into projects (id, user_id, name, created_at) values (${id}, ${userId}, ${name}, ${now()})`);
  return id;
}

export async function listProjects(userId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id, name, created_at from projects where user_id = ${userId} order by created_at desc`);
  return rowsOf<{ id: string; name: string; created_at: string }>(result);
}

export async function projectOwned(userId: string, id: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id, name from projects where id = ${id} and user_id = ${userId} limit 1`);
  return rowsOf<{ id: string; name: string }>(result)[0] ?? null;
}

export async function createShop(userId: string, input: { name: string; city: string; whatsapp: string; hours: string }) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.execute(sql`
    insert into shops (id, user_id, name, city, whatsapp, hours, created_at)
    values (${id}, ${userId}, ${input.name}, ${input.city}, ${input.whatsapp}, ${input.hours}, ${now()})
  `);
  return id;
}

export async function listShops(userId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id, name, city, whatsapp, hours from shops where user_id = ${userId} order by created_at desc`);
  return rowsOf<{ id: string; name: string; city: string | null; whatsapp: string | null; hours: string | null }>(result);
}

export async function shopOwned(userId: string, shopId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id from shops where id = ${shopId} and user_id = ${userId} limit 1`);
  return rowsOf(result).length > 0;
}

export async function addProduct(shopId: string, input: { name: string; priceFcfa: number; stock: number; description: string }) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.execute(sql`
    insert into products (id, shop_id, name, price_fcfa, stock, description)
    values (${id}, ${shopId}, ${input.name}, ${input.priceFcfa}, ${input.stock}, ${input.description})
  `);
  return id;
}

export async function listProducts(shopId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id, name, price_fcfa, stock, description from products where shop_id = ${shopId} order by name`);
  return rowsOf<{ id: string; name: string; price_fcfa: number; stock: number; description: string | null }>(result);
}

export async function addProspect(shopId: string, input: { name: string; phone: string; note: string }) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.execute(sql`
    insert into prospects (id, shop_id, name, phone, stage, note, updated_at)
    values (${id}, ${shopId}, ${input.name}, ${input.phone}, ${"nouveau"}, ${input.note}, ${now()})
  `);
  return id;
}

export async function listProspects(shopId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id, name, phone, stage, note from prospects where shop_id = ${shopId} order by updated_at desc`);
  return rowsOf<{ id: string; name: string; phone: string | null; stage: string; note: string | null }>(result);
}

export async function setProspectStage(shopId: string, id: string, stage: string) {
  const db = await getDb();
  await db.execute(sql`update prospects set stage = ${stage}, updated_at = ${now()} where id = ${id} and shop_id = ${shopId}`);
}

export async function addOrder(shopId: string, input: { totalFcfa: number; detail: string; prospectId?: string }) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.execute(sql`
    insert into orders (id, shop_id, prospect_id, total_fcfa, status, detail, created_at)
    values (${id}, ${shopId}, ${input.prospectId ?? null}, ${input.totalFcfa}, ${"commandé"}, ${input.detail}, ${now()})
  `);
  return id;
}

export async function listOrders(shopId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id, total_fcfa, status, detail, created_at from orders where shop_id = ${shopId} order by created_at desc`);
  return rowsOf<{ id: string; total_fcfa: number; status: string; detail: string; created_at: string }>(result);
}

export async function setOrderStatus(shopId: string, id: string, status: string) {
  const db = await getDb();
  await db.execute(sql`update orders set status = ${status} where id = ${id} and shop_id = ${shopId}`);
}

export async function addCampaign(shopId: string, network: string, caption: string) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.execute(sql`
    insert into campaigns (id, shop_id, network, caption, status, created_at)
    values (${id}, ${shopId}, ${network}, ${caption}, ${"brouillon"}, ${now()})
  `);
  return id;
}

export async function listCampaigns(shopId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id, network, caption, status from campaigns where shop_id = ${shopId} order by created_at desc`);
  return rowsOf<{ id: string; network: string; caption: string; status: string }>(result);
}

export async function shopReport(shopId: string) {
  const orders = await listOrders(shopId);
  const prospects = await listProspects(shopId);
  const revenue = orders.filter((order) => order.status === "payé" || order.status === "livré").reduce((sum, order) => sum + Number(order.total_fcfa), 0);
  return { prospects: prospects.length, orders: orders.length, revenue };
}

export async function addJob(userId: string, input: { label: string; cron: string; instruction: string }) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.execute(sql`
    insert into jobs (id, user_id, label, cron, instruction, enabled)
    values (${id}, ${userId}, ${input.label}, ${input.cron}, ${input.instruction}, true)
  `);
  return id;
}

export async function listJobs(userId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id, label, cron, instruction, enabled, last_run from jobs where user_id = ${userId} order by label`);
  return rowsOf<{ id: string; label: string; cron: string; instruction: string; enabled: boolean; last_run: string | null }>(result);
}

export async function dueJobs(nowDate: Date) {
  const db = await getDb();
  const result = await db.execute(sql`select id, user_id, label, cron, instruction, last_run from jobs where enabled = true`);
  return rowsOf<{ id: string; user_id: string; label: string; cron: string; instruction: string; last_run: string | null }>(result).filter((job) => {
    if (!cronMatches(job.cron, nowDate)) return false;
    if (!job.last_run) return true;
    return new Date(job.last_run).toISOString().slice(0, 16) !== nowDate.toISOString().slice(0, 16);
  });
}

export async function markJobRun(id: string) {
  const db = await getDb();
  await db.execute(sql`update jobs set last_run = ${now()} where id = ${id}`);
}

export async function addMcp(userId: string, name: string, url: string) {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.execute(sql`insert into mcp_servers (id, user_id, name, url, enabled) values (${id}, ${userId}, ${name}, ${url}, true)`);
  return id;
}

export async function listMcp(userId: string) {
  const db = await getDb();
  const result = await db.execute(sql`select id, name, url, enabled from mcp_servers where user_id = ${userId} order by name`);
  return rowsOf<{ id: string; name: string; url: string; enabled: boolean }>(result);
}
