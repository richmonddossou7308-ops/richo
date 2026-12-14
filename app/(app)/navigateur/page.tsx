export const dynamic = "force-dynamic";

export default function BrowserPage() {
  const enabled = process.env.PLAYWRIGHT_ENABLED === "1";
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Navigateur</h1>
      <p className="mt-4 text-muted">
        {enabled
          ? "Le navigateur de Richo est prêt."
          : "Le navigateur n'est pas encore disponible. Aucune page n'est ouverte pour le moment."}
      </p>
    </main>
  );
}
