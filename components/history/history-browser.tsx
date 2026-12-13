"use client";

import Link from "next/link";
import { useState } from "react";

type Item = { id: string; title: string; pinned: boolean; folderId: string | null; updatedAt: string };
type Folder = { id: string; name: string };

export function HistoryBrowser({ initialItems, initialFolders }: { initialItems: Item[]; initialFolders: Folder[] }) {
  const [items, setItems] = useState(initialItems);
  const [folders, setFolders] = useState(initialFolders);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [folderName, setFolderName] = useState("");

  async function reload(next = query) {
    const response = await fetch(`/api/conversations?q=${encodeURIComponent(next)}`);
    const data = (await response.json()) as { conversations?: Item[]; folders?: Folder[]; error?: string };
    if (!response.ok) {
      setError(data.error ?? "Recherche impossible.");
      return;
    }
    setItems(data.conversations ?? []);
    setFolders(data.folders ?? []);
  }

  async function patch(id: string, body: Record<string, unknown>) {
    const response = await fetch(`/api/conversations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Modification impossible.");
      return;
    }
    await reload();
  }

  async function remove(id: string) {
    if (!window.confirm("Supprimer cette conversation ?")) return;
    const response = await fetch(`/api/conversations/${id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Suppression impossible.");
      return;
    }
    await reload();
  }

  async function createFolder() {
    const response = await fetch("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: folderName }),
    });
    if (!response.ok) {
      setError("Le dossier n'a pas pu être créé.");
      return;
    }
    setFolderName("");
    await reload();
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Historique</h1>
      <input
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          void reload(event.target.value);
        }}
        placeholder="Rechercher"
        className="glass h-12 w-full rounded-full px-4 outline-none"
      />
      <div className="flex gap-2">
        <input value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="Nouveau dossier" className="h-11 flex-1 rounded-full border border-black/10 px-4" />
        <button type="button" className="h-11 rounded-full border border-black/10 px-4 text-sm" onClick={() => void createFolder()} disabled={!folderName.trim()}>
          Créer
        </button>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {items.length === 0 ? <p className="text-muted">Aucune conversation.</p> : null}
      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.id} className="glass rounded-[22px] p-4">
            <Link href={`/c/${item.id}`} className="font-medium">{item.title}</Link>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <button type="button" onClick={() => void patch(item.id, { pinned: !item.pinned })}>{item.pinned ? "Désépingler" : "Épingler"}</button>
              <button
                type="button"
                onClick={() => {
                  const title = window.prompt("Nouveau titre", item.title);
                  if (title?.trim()) void patch(item.id, { title: title.trim() });
                }}
              >
                Renommer
              </button>
              <button type="button" onClick={() => void remove(item.id)}>Supprimer</button>
              <select
                value={item.folderId ?? ""}
                onChange={(event) => void patch(item.id, { folderId: event.target.value || null })}
                className="rounded-full border border-black/10 bg-white px-2"
              >
                <option value="">Sans dossier</option>
                {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
              </select>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
