"use client";

import { useEffect, useState } from "react";

type Payload = {
  keyConfigured: boolean;
  probe: { responsesOk: boolean } | null;
  error?: string;
};

/**
 * Réglages côté utilisateur : un statut simple, rien de technique.
 * Toute la mécanique reste en arrière-plan, côté serveur.
 */
export function ModelPanel() {
  const [data, setData] = useState<Payload | null>(null);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/settings/model");
    const body = (await response.json().catch(() => ({}))) as Payload;
    if (response.ok) setData(body);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function check() {
    setChecking(true);
    setNotice(null);
    try {
      const response = await fetch("/api/settings/probe", { method: "POST" });
      if (response.body) {
        const reader = response.body.getReader();
        while (true) {
          const { done } = await reader.read();
          if (done) break;
        }
      }
      await load();
      setNotice("Vérification terminée.");
    } catch {
      setNotice("La vérification n'a pas abouti. Réessaie dans un instant.");
    } finally {
      setChecking(false);
    }
  }

  const ready = data?.probe?.responsesOk === true;
  return (
    <section className="glass space-y-3 rounded-[24px] p-5">
      <h2 className="text-xl font-semibold">Richo</h2>
      <p className="flex items-center gap-2 text-muted">
        <span className={ready ? "orb live" : "orb"} />
        {!data
          ? "Un instant…"
          : ready
            ? "Richo est prêt à répondre."
            : "Richo est momentanément indisponible. Réessaie dans un instant."}
      </p>
      <button
        type="button"
        onClick={() => void check()}
        disabled={checking}
        className="btn-accent h-11 rounded-full px-5 text-sm disabled:opacity-40"
      >
        {checking ? "Vérification…" : "Vérifier"}
      </button>
      {notice ? <p className="text-sm text-muted">{notice}</p> : null}
    </section>
  );
}
