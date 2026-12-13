import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <section className="glass rounded-[24px] p-8">
        <h1 className="text-2xl font-semibold">Page introuvable</h1>
        <Link href="/" className="mt-4 inline-block text-sm">Retour</Link>
      </section>
    </main>
  );
}
