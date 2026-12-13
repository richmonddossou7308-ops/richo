import { notFound } from "next/navigation";

const features: Record<string, { title: string; phase: string; text: string }> = {
  memoire: {
    title: "Mémoire",
    phase: "Phase 2",
    text: "Les faits, préférences et projets ne sont pas encore enregistrés. Rien n'est simulé.",
  },
  skills: {
    title: "Skills",
    phase: "Phase 3",
    text: "L'import des SKILL.md et la recherche sémantique ne sont pas branchés.",
  },
  navigateur: {
    title: "Navigateur",
    phase: "Phase 5",
    text: "Playwright n'est pas lancé. Richo ne visite aucune page pour l'instant.",
  },
  connecteurs: {
    title: "Connecteurs",
    phase: "Phase 5",
    text: "Aucun compte externe n'est connecté. Google, s'il est configuré, sert seulement à la connexion.",
  },
  studio: {
    title: "Studio",
    phase: "Phase 6",
    text: "Voix, vidéo et chansons ne sont pas branchées. Aucun fichier audio n'est inventé.",
  },
  taches: {
    title: "Tâches",
    phase: "Phase 6",
    text: "Les rappels et le cron ne tournent pas encore.",
  },
  clientplus: {
    title: "ClientPlus",
    phase: "Phase 7",
    text: "Les boutiques, commandes et relances ne sont pas encore dans l'application.",
  },
};

export default async function LaterPage({ params }: { params: Promise<{ feature: string }> }) {
  const { feature } = await params;
  const item = features[feature];
  if (!item) notFound();
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <p className="text-sm text-muted">{item.phase}</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">{item.title}</h1>
      <p className="mt-4 text-lg text-muted">{item.text}</p>
    </main>
  );
}
