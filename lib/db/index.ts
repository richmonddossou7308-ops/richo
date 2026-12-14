import "server-only";

import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { MIGRATIONS } from "./migrate";
import * as schema from "./schema";

export type AppDatabase = PgliteDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { richoDb?: Promise<AppDatabase> };

export function getDb(): Promise<AppDatabase> {
  if (!globalForDb.richoDb) globalForDb.richoDb = open();
  return globalForDb.richoDb;
}

async function open(): Promise<AppDatabase> {
  try {
    const db = process.env.DATABASE_URL ? await openPostgres() : await openLocal();
    for (const statement of MIGRATIONS) {
      await db.execute(sql.raw(statement));
    }
    return db;
  } catch (error) {
    globalForDb.richoDb = undefined;
    throw error;
  }
}

async function openLocal(): Promise<AppDatabase> {
  const { PGlite } = await import("@electric-sql/pglite");
  // Sur Vercel, le système de fichiers du projet est en lecture seule :
  // seule /tmp est inscriptible (base de test temporaire, DATABASE_URL
  // reste la voie durable en production).
  const dir = process.env.VERCEL
    ? path.join("/tmp", "richo-pglite")
    : path.join(process.cwd(), "data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  return drizzlePglite(client, { schema });
}

async function openPostgres(): Promise<AppDatabase> {
  const pg = await import("pg");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  // Le schéma est le même. Le cast isole l'appelant du type du pilote.
  return drizzlePg(pool, { schema }) as unknown as AppDatabase;
}

export function databaseMode(): "postgres" | "pglite" {
  return process.env.DATABASE_URL ? "postgres" : "pglite";
}
