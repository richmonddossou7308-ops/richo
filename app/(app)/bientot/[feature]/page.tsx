import Link from "next/link";

const features: Record<string, { title: string; phase: string; text: string }> = {
  memoire: {
    title: "Mémoire",
    phase: "Bientôt",
    text: "Les faits, préférences et projets ne sont pas encore enregistrés. Rien n'est simulé.",
  },
  skills: {
    title: "Skills",
    phase: "Bientôt",
    text: "L'import des SKILL.md et la recherche sémantique ne sont pas branchés.",
  },
  navigateur: {
    title: "Navigateur",
    phase: "Bientôt",
    text: "Richo ne visite aucune page pour l'instant.",
  },
  connecteurs: {
    title: "Connecteurs",
    phase: "Bientôt",
    text: "Aucun compte externe n'est connecté. Google, s'il est configuré, sert seulement à la connexion.",
  },
  studio: {
    title: "Studio",
    phase: "Bientôt",
    text: "Voix, vidéo et chansons ne sont pas branchées. Aucun fichier audio n'est inventé.",
  },
  taches: {
    title: "Tâches",
    phase: "Bientôt",
    text: "Les rappels et le cron ne tournent pas encore.",
  },
  clientplus: {
    title: "ClientPlus",
    phase: "Bientôt",
    text: "Les boutiques, commandes et relances ne sont pas encore dans l'application.",
  },
};

export default async function LaterPage({ params }: { params: Promise<{ feature: string }> }) {
  const { feature } = await params;
  const item = features[feature];
  if (!item) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <section className="glass rounded-[24px] p-8">
          <h1 className="text-2xl font-semibold">Bientôt disponible</h1>
          <p className="mt-2 text-muted">Cette fonction arrive. En attendant, Richo peut déjà discuter et créer avec toi.</p>
          <Link href="/" className="btn-accent mt-5 inline-flex h-11 items-center rounded-full px-5 text-sm">Retour à Richo</Link>
        </section>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <p className="text-sm text-muted">{item.phase}</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">{item.title}</h1>
      <p className="mt-4 text-lg text-muted">{item.text}</p>
    </main>
  );
}
