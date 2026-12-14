"use client";

import { useEffect, useState } from "react";
import { REASONING_EFFORTS, type ProbeReport } from "@/lib/ai/types";

type Payload = {
  keyConfigured: boolean;
  baseUrl: string;
  urlError: string | null;
  envModel: string;
  actorConfigured: boolean;
  devAuthSecret: boolean;
  database: "postgres" | "pglite";
  databaseOk: boolean;
  settings: {
    model: string | null;
    maxOutputTokens: number;
    reasoningEffort: string;
    temperature: number | null;
  } | null;
  probe: ProbeReport | null;
  usage: { inputTokens: number; outputTokens: number; totalTokens: number };
  cost: { usd: number | null; note: string };
  error?: string;
};

export function ModelPanel() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [steps, setSteps] = useState<Array<{ name: string; ok: boolean; detail: string }>>([]);
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/settings/model");
    const body = (await response.json()) as Payload;
    if (!response.ok) {
      setError(body.error ?? "Réglages indisponibles.");
      return;
    }
    setData(body);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function test() {
    setTesting(true);
    setError(null);
    setSteps([]);
    const response = await fetch("/api/settings/probe", { method: "POST" });
    if (!response.ok || !response.body) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "La sonde n'a pas démarré.");
      setTesting(false);
      return;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        const line = block.split("\n").find((item) => item.startsWith("data:"));
        if (!line) continue;
        const event = JSON.parse(line.slice(5).trim()) as { type: string; name?: string; ok?: boolean; detail?: string; message?: string };
        if (event.type === "step" && event.name && typeof event.ok === "boolean" && event.detail) {
          setSteps((current) => [...current, { name: event.name!, ok: event.ok!, detail: event.detail! }]);
        }
        if (event.type === "error" && event.message) setError(event.message);
      }
    }
    setTesting(false);
    await load();
  }

  async function save(formData: FormData) {
    setNotice(null);
    setError(null);
    const temperatureField = formData.get("temperature");
    const temperatureRaw = temperatureField === null ? "" : String(temperatureField);
    const response = await fetch("/api/settings/model", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: String(formData.get("model") ?? "") || null,
        maxOutputTokens: Number(formData.get("maxOutputTokens")),
        reasoningEffort: String(formData.get("reasoningEffort")),
        temperature: temperatureRaw === "" ? null : Number(temperatureRaw),
      }),
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string; temperatureIgnored?: boolean };
    if (!response.ok) {
      setError(body.error ?? "Enregistrement impossible.");
      return;
    }
    setNotice(body.temperatureIgnored ? "Enregistré. La température a été ignorée : le modèle ne l'accepte pas." : "Enregistré.");
    await load();
  }

  if (!data) return <p className="text-muted">Chargement des réglages…</p>;
  const probe = data.probe;
  const temperatureOk = probe?.temperatureAccepted === true;

  return (
    <div className="space-y-6">
      <section className="glass space-y-3 rounded-[24px] p-5">
        <h2 className="text-xl font-semibold">Modèle</h2>
        <p>
          {data.keyConfigured
            ? "Clé présente côté serveur (fichier .env.local, jamais dans le navigateur)."
            : "Non connecté — configurez la clé hors application : dans un terminal, npm run config:node (ou npm run config sous Windows), puis relancez npm run dev. Ne la collez pas ici ni dans le chat."}
        </p>
        <p className="text-sm text-muted">URL : {data.baseUrl}</p>
        <p className="text-sm text-muted">Modèle d&apos;environnement : {data.envModel}</p>
        <p className="text-sm text-muted">
          En-tête optionnel : {data.actorConfigured ? "présent dans l'environnement, envoyé seulement s'il est nécessaire." : "absent."}
        </p>
        {data.urlError ? <p className="text-sm text-red-700">{data.urlError}</p> : null}
        {data.devAuthSecret ? <p className="text-sm text-amber-800">AUTH_SECRET absent : secret de développement temporaire, à remplacer.</p> : null}
        <p className="text-sm text-muted">
          Base : {data.database === "pglite" ? "fichier local" : "PostgreSQL"} — {data.databaseOk ? "elle répond." : "elle ne répond pas."}
        </p>
        <button type="button" onClick={() => void test()} disabled={testing} className="btn-accent h-11 rounded-full px-5 text-sm disabled:opacity-40">
          {testing ? "Test en cours…" : "Tester"}
        </button>
        {steps.length > 0 ? (
          <ul className="space-y-2 text-sm">
            {steps.map((step) => (
              <li key={step.name}>
                <strong>{step.name}</strong> — {step.ok ? "réussi" : "non concluant"}. {step.detail}
              </li>
            ))}
          </ul>
        ) : null}
        {probe ? <ProbeSummary probe={probe} /> : <p className="text-sm text-muted">Aucune sonde enregistrée.</p>}
      </section>

      <section className="glass rounded-[24px] p-5">
        <h2 className="text-xl font-semibold">Réglages du tour</h2>
        <form action={(formData) => void save(formData)} className="mt-4 space-y-4">
          <label className="block text-sm">
            Modèle
            <select name="model" defaultValue={data.settings?.model ?? ""} className="mt-1 h-11 w-full rounded-2xl border border-black/10 bg-white px-3" disabled={!probe || probe.modelIds.length === 0}>
              <option value="">Utiliser {data.envModel}</option>
              {(probe?.modelIds ?? []).map((id) => <option key={id} value={id}>{id}</option>)}
            </select>
          </label>
          {!probe || probe.modelIds.length === 0 ? <p className="text-sm text-muted">Lancez un test pour charger la liste réelle.</p> : null}
          <label className="block text-sm">
            Longueur max
            <input name="maxOutputTokens" type="number" min={256} max={16000} defaultValue={data.settings?.maxOutputTokens ?? 4096} className="mt-1 h-11 w-full rounded-2xl border border-black/10 px-3" />
          </label>
          <label className="block text-sm">
            Raisonnement
            <select name="reasoningEffort" defaultValue={data.settings?.reasoningEffort ?? "medium"} className="mt-1 h-11 w-full rounded-2xl border border-black/10 bg-white px-3">
              {REASONING_EFFORTS.map((effort) => <option key={effort} value={effort}>{effort}</option>)}
            </select>
          </label>
          {temperatureOk ? (
            <label className="block text-sm">
              Température
              <input name="temperature" type="number" min={0} max={2} step={0.1} defaultValue={data.settings?.temperature ?? 0.7} className="mt-1 h-11 w-full rounded-2xl border border-black/10 px-3" />
            </label>
          ) : (
            <p className="text-sm text-muted">Température masquée : le modèle ne l&apos;a pas acceptée, ou la sonde n&apos;a pas encore conclu.</p>
          )}
          <button className="btn-accent h-11 rounded-full px-5 text-sm" type="submit">Enregistrer</button>
          {notice ? <p className="text-sm">{notice}</p> : null}
        </form>
      </section>

      <section className="glass rounded-[24px] p-5 text-sm">
        <h2 className="text-xl font-semibold">Usage</h2>
        <p className="mt-2">{data.usage.inputTokens} jetons en entrée, {data.usage.outputTokens} en sortie.</p>
        <p className="mt-1 text-muted">{data.cost.usd === null ? data.cost.note : `${data.cost.usd.toFixed(4)} $ — ${data.cost.note}`}</p>
      </section>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

function ProbeSummary({ probe }: { probe: ProbeReport }) {
  return (
    <div className="space-y-1 text-sm text-muted">
      <p>Responses : {probe.responsesOk ? "disponible" : "indisponible"}. {probe.responsesDetail}</p>
      <p>{probe.degraded ? "Mode dégradé actif : texte seul, sans outils." : "Pas de mode dégradé."}</p>
      <p>Outil factice : {probe.toolDetail}</p>
      <p>Température : {probe.temperatureDetail}</p>
      <p>En-tête : {probe.headerDetail}</p>
      <p>Recherche native : {label(probe.webSearch)}. Image native : {label(probe.imageGeneration)}. {probe.nativeDetail}</p>
      <p>
        Modèle configuré {probe.modelFound ? "trouvé dans la liste." : "absent de la liste."}
        {probe.suggestions.length > 0 ? ` Proches : ${probe.suggestions.join(", ")}.` : ""}
      </p>
      <p>{probe.modelCount} modèles au total, {probe.modelIds.length} conservés pour le menu.</p>
    </div>
  );
}

function label(status: ProbeReport["webSearch"]) {
  if (status === "schema_accepte") return "schéma accepté, exécution non vérifiée";
  if (status === "schema_refuse") return "refusé";
  if (status === "echec") return "échec du test";
  return "non testé";
}
