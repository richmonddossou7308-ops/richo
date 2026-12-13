"use client";

import { signOut } from "next-auth/react";
import { useState } from "react";

export function AccountPanel({ email, google }: { email: string; google: boolean }) {
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setError(null);
    const response = await fetch("/api/account", { method: "DELETE" });
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Suppression impossible.");
      return;
    }
    await signOut({ callbackUrl: "/login" });
  }

  return (
    <section className="glass space-y-4 rounded-[24px] p-5">
      <h2 className="text-xl font-semibold">Compte</h2>
      <p>{email}</p>
      <p className="text-sm text-muted">Google : {google ? "configuré." : "Non connecté."}</p>
      <button type="button" className="h-11 rounded-full border border-black/10 px-4 text-sm" onClick={() => void signOut({ callbackUrl: "/login" })}>
        Se déconnecter
      </button>
      <div className="space-y-2 border-t border-black/5 pt-4">
        <p className="text-sm">Pour supprimer le compte et ses conversations, écrivez SUPPRIMER.</p>
        <input value={confirm} onChange={(event) => setConfirm(event.target.value)} className="h-11 w-full rounded-2xl border border-black/10 px-3" />
        <button type="button" disabled={confirm !== "SUPPRIMER"} className="h-11 rounded-full bg-red-50 px-4 text-sm text-red-700 disabled:opacity-40" onClick={() => void remove()}>
          Supprimer mon compte
        </button>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
      </div>
    </section>
  );
}
