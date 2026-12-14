import Link from "next/link";
import { formatFcfa, subscriptionPrice } from "@/lib/clientplus/money";
import { Logo } from "@/components/brand/logo";

export default function OfferPage() {
  const prices = subscriptionPrice();
  return (
    <main className="halo flex min-h-dvh items-center justify-center px-4">
      <section className="glass relative z-10 max-w-lg space-y-4 rounded-[28px] p-8">
        <Logo />
        <h1 className="text-4xl font-semibold tracking-tight">ClientPlus</h1>
        <p>Pour les commerces. Photos, prix en FCFA, prospects et commandes dans Richo.</p>
        <p>Bêta : {formatFcfa(prices.beta)} le premier mois, puis {formatFcfa(prices.monthly)} par mois. Le paiement en ligne n&apos;est pas connecté : l&apos;inscription se fait en créant un compte, sans carte bancaire.</p>
        <Link href="/register" className="btn-accent inline-flex h-11 items-center rounded-full px-5 text-sm">Créer un compte</Link>
      </section>
    </main>
  );
}
