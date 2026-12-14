import Link from "next/link";
import { Brain, Compass, FolderKanban, ListTodo, Music4, PlugZap, Sparkles, Store } from "lucide-react";

const items = [
  { href: "/memory", label: "Mémoire", text: "Ce que Richo retient de toi", icon: Brain },
  { href: "/skills", label: "Skills", text: "Les savoir-faire de Richo", icon: Sparkles },
  { href: "/projets", label: "Projets", text: "Sites et fichiers créés", icon: FolderKanban },
  { href: "/navigateur", label: "Navigateur", text: "Visiter des pages web", icon: Compass },
  { href: "/connecteurs", label: "Connecteurs", text: "Tes comptes et services", icon: PlugZap },
  { href: "/studio", label: "Studio", text: "Chansons, voix et vidéos", icon: Music4 },
  { href: "/taches", label: "Tâches", text: "Rappels et travaux programmés", icon: ListTodo },
  { href: "/clientplus", label: "ClientPlus", text: "Ta boutique et tes clients", icon: Store },
];

export function SettingsNav() {
  return (
    <section className="glass rounded-[24px] p-5">
      <h2 className="text-xl font-semibold">Explorer Richo</h2>
      <p className="mt-1 text-sm text-muted">Toutes les fonctions, au même endroit.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <Link key={item.href} href={item.href} className="group rounded-[20px] border border-[#F0E4CF] bg-white/70 p-4 transition hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_14px_30px_rgba(168,132,79,0.12)]">
            <item.icon size={20} className="text-accent" />
            <span className="mt-2 block font-medium">{item.label}</span>
            <span className="mt-0.5 block text-sm text-muted">{item.text}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
