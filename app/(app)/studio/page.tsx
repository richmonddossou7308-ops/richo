import { askLyrics } from "@/lib/actions/app";

export const dynamic = "force-dynamic";

export default function StudioPage() {
  const audio = Boolean(process.env.ACE_STEP_URL?.trim());
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Studio</h1>
      <p className="text-muted">
        {audio ? "ACE-Step est configuré." : "Audio : Non connecté. Aucun fichier MP3 n'est inventé. Richo peut écrire les paroles."}
      </p>
      <p className="text-sm text-muted">Vidéo, voix et appel téléphonique : Non connecté.</p>
      <form action={askLyrics} className="glass space-y-2 rounded-[24px] p-4">
        <input name="theme" required placeholder="Thème" className="h-11 w-full rounded-2xl border border-black/10 px-3" />
        <input name="style" placeholder="Style, par exemple afrobeats" className="h-11 w-full rounded-2xl border border-black/10 px-3" />
        <input name="voice" placeholder="Voix féminine, masculine, ou instrumental" className="h-11 w-full rounded-2xl border border-black/10 px-3" />
        <button className="btn-accent h-11 rounded-full px-4 text-sm" type="submit">Écrire les paroles</button>
      </form>
    </main>
  );
}
