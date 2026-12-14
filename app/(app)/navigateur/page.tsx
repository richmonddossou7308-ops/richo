export const dynamic = "force-dynamic";

export default function BrowserPage() {
  const enabled = process.env.PLAYWRIGHT_ENABLED === "1";
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Navigateur</h1>
      <p className="mt-4 text-muted">
        {enabled
          ? "Playwright est marqué activé. L'ouverture réelle dépend du paquet installé sur le serveur."
          : "Non connecté. Playwright n'est pas activé. Aucune page n'est ouverte et aucun cookie n'est enregistré."}
      </p>
    </main>
  );
}
