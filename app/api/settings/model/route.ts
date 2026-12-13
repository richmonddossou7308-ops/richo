import { NextResponse } from "next/server";
import { z } from "zod";
import { estimateUsd } from "@/lib/ai/cost";
import { REASONING_EFFORTS } from "@/lib/ai/types";
import { publicXingchiConfig } from "@/lib/ai/xingchi";
import { databaseMode } from "@/lib/db";
import { getProbe, getSettings, pingDatabase, saveSettings, usageTotals } from "@/lib/db/repo";
import { logServerError } from "@/lib/log";
import { googleConfigured } from "@/lib/auth";
import { usingDevAuthSecret } from "@/lib/secret";
import { apiUser } from "@/lib/session";

const schema = z.object({
  model: z.string().trim().min(1).max(200).nullable(),
  maxOutputTokens: z.number().int().min(256).max(16_000),
  reasoningEffort: z.enum(REASONING_EFFORTS),
  temperature: z.number().min(0).max(2).nullable(),
});

export async function GET() {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const config = publicXingchiConfig();
  let databaseOk = false;
  try {
    await pingDatabase();
    databaseOk = true;
  } catch (error) {
    logServerError("database", error);
  }
  const settings = databaseOk ? await getSettings(user.id) : null;
  const probe = databaseOk ? await getProbe() : null;
  const usage = databaseOk ? await usageTotals(user.id).catch(() => ({ inputTokens: 0, outputTokens: 0, totalTokens: 0 })) : { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  const cost = estimateUsd(usage);
  return NextResponse.json({
    keyConfigured: config.keyConfigured,
    baseUrl: config.baseUrl,
    urlError: config.urlError,
    envModel: config.model,
    actorConfigured: config.actorConfigured,
    googleConfigured: googleConfigured(),
    devAuthSecret: usingDevAuthSecret(),
    database: databaseMode(),
    databaseOk,
    settings: settings
      ? {
          model: settings.model,
          maxOutputTokens: settings.maxOutputTokens,
          reasoningEffort: settings.reasoningEffort,
          temperature: settings.temperature === null ? null : Number(settings.temperature),
        }
      : null,
    probe,
    usage,
    cost,
  });
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Réglages invalides." }, { status: 400 });
  try {
    const probe = await getProbe();
    if (parsed.data.model && probe && probe.modelIds.length > 0 && !probe.modelIds.includes(parsed.data.model)) {
      return NextResponse.json({ error: "Ce modèle n'est pas dans la liste renvoyée par Xingchi." }, { status: 400 });
    }
    if (parsed.data.model && (!probe || probe.modelIds.length === 0)) {
      return NextResponse.json({ error: "Lancez Tester pour charger la liste réelle avant de choisir un modèle." }, { status: 400 });
    }
    const temperature = probe?.temperatureAccepted === true ? parsed.data.temperature : null;
    await saveSettings(user.id, { ...parsed.data, temperature });
    return NextResponse.json({
      ok: true,
      temperatureIgnored: parsed.data.temperature !== null && temperature === null,
    });
  } catch (error) {
    logServerError("settings", error);
    return NextResponse.json({ error: "Les réglages n'ont pas pu être enregistrés." }, { status: 503 });
  }
}
