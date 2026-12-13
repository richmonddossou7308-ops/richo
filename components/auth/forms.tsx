"use client";

import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";

export function LoginForm({ google, failed }: { google: boolean; failed: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(failed ? "E-mail ou mot de passe incorrect." : null);
  const [pending, setPending] = useState(false);

  async function onSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    const result = await signIn("credentials", {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      redirect: false,
    });
    setPending(false);
    if (result?.error) {
      setError("E-mail ou mot de passe incorrect.");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <AuthCard title="Connexion">
      <form action={(data) => void onSubmit(data)} className="space-y-3">
        <Field name="email" type="email" label="E-mail" />
        <Field name="password" type="password" label="Mot de passe" />
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <button className="btn-accent h-11 w-full rounded-full" disabled={pending} type="submit">
          {pending ? "Connexion…" : "Entrer"}
        </button>
      </form>
      <GoogleButton enabled={google} />
      <p className="text-center text-sm text-muted">
        Pas de compte ? <Link href="/register" className="text-foreground">Créer un compte</Link>
      </p>
    </AuthCard>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    const payload = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
    };
    const response = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setPending(false);
      setError(data.error ?? "Inscription impossible.");
      return;
    }
    const result = await signIn("credentials", { email: payload.email, password: payload.password, redirect: false });
    setPending(false);
    if (result?.error) {
      router.push("/login");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <AuthCard title="Créer un compte">
      <form action={(data) => void onSubmit(data)} className="space-y-3">
        <Field name="name" type="text" label="Nom" />
        <Field name="email" type="email" label="E-mail" />
        <Field name="password" type="password" label="Mot de passe" />
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <button className="btn-accent h-11 w-full rounded-full" disabled={pending} type="submit">
          {pending ? "Création…" : "Créer le compte"}
        </button>
      </form>
      <p className="text-center text-sm text-muted">
        Déjà inscrit ? <Link href="/login" className="text-foreground">Se connecter</Link>
      </p>
    </AuthCard>
  );
}

function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="halo flex min-h-dvh items-center justify-center px-4">
      <section className="glass relative z-10 w-full max-w-md space-y-5 rounded-[28px] p-8">
        <Logo />
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {children}
      </section>
    </main>
  );
}

function Field({ name, type, label }: { name: string; type: string; label: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-muted">{label}</span>
      <input name={name} type={type} required className="h-11 w-full rounded-2xl border border-black/10 bg-white px-3 outline-none" />
    </label>
  );
}

function GoogleButton({ enabled }: { enabled: boolean }) {
  if (!enabled) {
    return (
      <button type="button" disabled className="h-11 w-full rounded-full border border-black/10 text-sm text-muted opacity-80">
        Google — Non connecté
      </button>
    );
  }
  return (
    <button type="button" className="h-11 w-full rounded-full border border-black/10 text-sm" onClick={() => void signIn("google", { callbackUrl: "/" })}>
      Continuer avec Google
    </button>
  );
}
