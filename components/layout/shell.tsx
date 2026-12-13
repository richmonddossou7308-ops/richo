"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { History, Menu, Plus, Settings, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Splash } from "@/components/brand/splash";
import { cn } from "@/lib/utils";

export type ShellConversation = { id: string; title: string; pinned: boolean };

const later = [
  { href: "/bientot/memoire", label: "Mémoire", phase: "Phase 2" },
  { href: "/bientot/skills", label: "Skills", phase: "Phase 3" },
  { href: "/bientot/navigateur", label: "Navigateur", phase: "Phase 5" },
  { href: "/bientot/connecteurs", label: "Connecteurs", phase: "Phase 5" },
  { href: "/bientot/studio", label: "Studio", phase: "Phase 6" },
  { href: "/bientot/taches", label: "Tâches", phase: "Phase 6" },
  { href: "/bientot/clientplus", label: "ClientPlus", phase: "Phase 7" },
];

export function Shell({
  name,
  conversations,
  dbOk,
  children,
}: {
  name: string;
  conversations: ShellConversation[];
  dbOk: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const nav = (
    <div className="flex h-full flex-col gap-6">
      <div className="flex items-center justify-between">
        <Link href="/" onClick={() => setOpen(false)}><Logo /></Link>
        <button type="button" className="rounded-full p-2 lg:hidden" onClick={() => setOpen(false)} aria-label="Fermer le menu">
          <X size={18} />
        </button>
      </div>
      <Link href="/" onClick={() => setOpen(false)} className="btn-accent inline-flex h-11 items-center justify-center gap-2 rounded-full text-sm font-medium">
        <Plus size={16} /> Nouvelle conversation
      </Link>
      <nav className="space-y-1 text-sm">
        <ShellLink href="/history" active={pathname === "/history"} icon={<History size={16} />} onClick={() => setOpen(false)}>
          Historique
        </ShellLink>
        {later.map((item) => (
          <ShellLink key={item.href} href={item.href} active={pathname === item.href} onClick={() => setOpen(false)}>
            <span className="flex-1">{item.label}</span>
            <span className="text-[11px] text-muted">{item.phase}</span>
          </ShellLink>
        ))}
      </nav>
      <div className="min-h-0 flex-1 space-y-1 overflow-auto">
        <p className="px-3 text-xs uppercase tracking-wide text-muted">Récentes</p>
        {conversations.length === 0 ? <p className="px-3 text-sm text-muted">Aucune conversation</p> : null}
        {conversations.map((item) => (
          <Link
            key={item.id}
            href={`/c/${item.id}`}
            onClick={() => setOpen(false)}
            className={cn("block truncate rounded-2xl px-3 py-2 text-sm hover:bg-black/5", pathname === `/c/${item.id}` && "bg-white")}
          >
            {item.pinned ? "• " : ""}{item.title}
          </Link>
        ))}
      </div>
      <Link href="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-2xl px-3 py-2 text-sm hover:bg-black/5">
        <Settings size={16} /> Réglages
        <span className="ml-auto truncate text-muted">{name || "Compte"}</span>
      </Link>
    </div>
  );

  return (
    <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1440px]">
      <Splash />
      <aside className="glass m-4 hidden w-[280px] shrink-0 rounded-[24px] p-4 lg:block">{nav}</aside>
      {open ? (
        <div className="fixed inset-0 z-40 bg-white/40 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="glass m-3 h-[calc(100%-1.5rem)] w-[min(100%-1.5rem,320px)] rounded-[24px] p-4" onClick={(event) => event.stopPropagation()}>
            {nav}
          </aside>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 px-4 py-4 lg:hidden">
          <button type="button" className="glass grid h-11 w-11 place-items-center rounded-full" onClick={() => setOpen(true)} aria-label="Ouvrir le menu">
            <Menu size={18} />
          </button>
          <Logo size={28} />
        </header>
        {!dbOk ? (
          <p className="mx-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            La base de données ne répond pas. Les conversations ne peuvent pas être enregistrées.
          </p>
        ) : null}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

function ShellLink({
  href,
  active,
  children,
  icon,
  onClick,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
  icon?: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <Link href={href} onClick={onClick} className={cn("flex items-center gap-2 rounded-2xl px-3 py-2 hover:bg-black/5", active && "bg-white")}>
      {icon}
      {children}
    </Link>
  );
}
