"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { suggestions } from "@/lib/suggestions";
import { Composer, uploadFiles, type PendingFile } from "./composer";

export function HomeChat({ name }: { name: string }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [value, setValue] = useState("");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hello, setHello] = useState("Bonjour");
  useEffect(() => {
    setHello(new Date().getHours() < 18 ? "Bonjour" : "Bonsoir");
  }, []);
  const first = name.trim().split(" ")[0];

  async function pick(list: FileList) {
    setError(null);
    const result = await uploadFiles(list);
    setFiles((current) => [...current, ...result.files].slice(0, 4));
    if (result.error) setError(result.error);
  }

  async function submit(text = value) {
    const content = text.trim();
    if (!content && files.length === 0) return;
    setBusy(true);
    setError(null);
    const response = await fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, attachmentIds: files.map((file) => file.id) }),
    });
    const data = (await response.json().catch(() => ({}))) as { id?: string; error?: string };
    if (!response.ok || !data.id) {
      setBusy(false);
      setError(data.error ?? "La conversation n'a pas pu démarrer.");
      return;
    }
    sessionStorage.setItem("richo:autostart", data.id);
    router.push(`/c/${data.id}`);
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pb-10 pt-6 sm:pt-16">
      <div>
        <p className="text-sm text-muted">{hello}{first ? `, ${first}` : ""}</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">Que fait-on ?</h1>
      </div>
      <Composer
        value={value}
        onChange={setValue}
        onSubmit={() => void submit()}
        onStop={() => undefined}
        streaming={false}
        disabled={busy}
        files={files}
        onPick={(list) => void pick(list)}
        onRemove={(id) => setFiles((current) => current.filter((file) => file.id !== id))}
        error={error}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {suggestions.map((item, index) => (
          <motion.button
            key={item.title}
            type="button"
            disabled={busy}
            onClick={() => void submit(item.prompt)}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04 }}
            className="glass rounded-[22px] p-4 text-left"
          >
            <span className="text-[11px] uppercase tracking-wide text-muted">{item.phase}</span>
            <span className="mt-2 block text-base font-medium">{item.title}</span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
