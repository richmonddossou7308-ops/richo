"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <section className="glass max-w-md rounded-[24px] p-8">
        <h1 className="text-2xl font-semibold">Quelque chose s&apos;est interrompu.</h1>
        <button type="button" className="btn-accent mt-6 h-11 rounded-full px-5" onClick={reset}>
          Réessayer
        </button>
      </section>
    </main>
  );
}
