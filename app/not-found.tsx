import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <section className="glass rounded-[24px] p-8">
        <Logo />
        <h1 className="mt-4 text-2xl font-semibold">Cette page n&apos;existe pas</h1>
        <p className="mt-2 text-muted">Pas de souci, Richo est juste à côté.</p>
        <Link href="/" className="btn-accent mt-5 inline-flex h-11 items-center rounded-full px-5 text-sm">Retour à Richo</Link>
      </section>
    </main>
  );
}
