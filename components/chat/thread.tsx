"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { AttachmentMeta, ChatMessageView } from "@/lib/ai/types";
import { Composer, uploadFiles, type PendingFile } from "./composer";
import { Markdown } from "./markdown";
import { mergeServerMessages } from "@/lib/chat/merge";
import { readChatStream } from "./stream";

export function Thread({
  conversationId,
  initialTitle,
  initialMessages,
}: {
  conversationId: string;
  initialTitle: string;
  initialMessages: ChatMessageView[];
}) {
  const router = useRouter();
  const [title] = useState(initialTitle);
  const [messages, setMessages] = useState(initialMessages);
  const [value, setValue] = useState("");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [approval, setApproval] = useState<{ id: string; title: string; detail: string } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const streamingRef = useRef(false);
  const lastServerSignature = useRef(JSON.stringify(initialMessages.map((m) => m.id)));

  // Le serveur renvoie l'historique complet après chaque échange
  // (router.refresh) : on le fusionne au lieu de l'ignorer, sinon les
  // réponses déjà affichées disparaissent à l'envoi suivant.
  useEffect(() => {
    const signature = JSON.stringify(initialMessages.map((m) => m.id));
    if (signature === lastServerSignature.current) return;
    lastServerSignature.current = signature;
    if (streamingRef.current) return;
    setMessages((current) => mergeServerMessages(current, initialMessages));
  }, [initialMessages]);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, status]);

  async function generate() {
    const controller = new AbortController();
    abort.current = controller;
    setStreaming(true);
    streamingRef.current = true;
    const pendingId = `pending-${crypto.randomUUID()}`;
    setError(null);
    setStatus("Richo travaille…");
    setMessages((current) => [
      ...current,
      { id: pendingId, role: "assistant", content: "", attachments: [], usage: null, createdAt: new Date().toISOString() },
    ]);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId }),
        signal: controller.signal,
      });
      await readChatStream(response, (event) => {
        if (event.type === "status") setStatus("Richo travaille…");
        if (event.type === "text") {
          setMessages((current) => current.map((message) => message.id === pendingId ? { ...message, content: message.content + event.delta } : message));
        }
        if (event.type === "error") setError(event.message);
        if (event.type === "approval") setApproval({ id: event.id, title: event.title, detail: event.detail });
        if (event.type === "activity" && event.state !== "wait") setApproval(null);
      });
    } catch (caught) {
      if (!controller.signal.aborted) {
        setError(caught instanceof Error ? caught.message : "La réponse s'est interrompue.");
      }
    } finally {
      // Historique complet depuis le serveur : source de vérité, aucun
      // échange perdu ni dupliqué. En cas d'échec réseau, on garde
      // l'affichage local en renommant le placeholder en message local.
      try {
        const history = await fetch(`/api/conversations/${conversationId}/messages`);
        if (history.ok) {
          const data = (await history.json()) as { messages?: ChatMessageView[] };
          if (Array.isArray(data.messages)) {
            lastServerSignature.current = JSON.stringify(data.messages.map((m) => m.id));
            setMessages((current) => mergeServerMessages(current, data.messages as ChatMessageView[]));
          }
        } else {
          throw new Error("history");
        }
      } catch {
        setMessages((current) =>
          current.map((message) =>
            message.id === pendingId && message.content.trim()
              ? { ...message, id: `local-${crypto.randomUUID()}` }
              : message,
          ).filter((message) => message.id !== pendingId || message.content.trim()),
        );
      }
      setStreaming(false);
      streamingRef.current = false;
      setStatus(null);
      abort.current = null;
      router.refresh();
    }
  }

  useEffect(() => {
    if (sessionStorage.getItem("richo:autostart") !== conversationId) return;
    sessionStorage.removeItem("richo:autostart");
    const timer = window.setTimeout(() => {
      void generate();
    }, 0);
    return () => window.clearTimeout(timer);
    // Le démarrage automatique ne doit partir qu'une fois pour cette conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  async function submit() {
    const content = value.trim();
    if (!content && files.length === 0) return;
    setError(null);
    const response = await fetch(`/api/conversations/${conversationId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, attachmentIds: files.map((file) => file.id) }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "Le message n'a pas pu être envoyé.");
      return;
    }
    const attachments: AttachmentMeta[] = files.map((file) => ({ id: file.id, name: file.name, mime: file.mime, size: file.size }));
    setMessages((current) => [
      ...current.filter((message) => !(message.id.startsWith("pending-") && !message.content.trim())),
      { id: `local-${crypto.randomUUID()}`, role: "user", content, attachments, usage: null, createdAt: new Date().toISOString() },
    ]);
    setValue("");
    setFiles([]);
    await generate();
  }

  const last = messages[messages.length - 1];
  const waiting = last?.role === "user" && !streaming;

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col px-4 pb-4">
      <h1 className="truncate py-4 text-lg font-medium">{title}</h1>
      {approval ? (
        <div className="glass mb-4 rounded-[22px] p-4">
          <p className="text-sm"><strong>{approval.title}</strong></p>
          <p className="mt-1 text-sm text-muted">{approval.detail}</p>
          <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn-accent h-10 rounded-full px-4 text-sm" onClick={() => void fetch("/api/approvals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: approval.id, decision: "allow" }) })}>Autoriser</button>
          <button type="button" className="h-10 rounded-full border border-black/10 px-4 text-sm" onClick={() => void fetch("/api/approvals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: approval.id, decision: "always" }) })}>Toujours</button>
          <button type="button" className="h-10 rounded-full border border-black/10 px-4 text-sm" onClick={() => void fetch("/api/approvals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: approval.id, decision: "deny" }) })}>Refuser</button>
          </div>
        </div>
      ) : null}
      <div ref={scroller} className="min-h-0 flex-1 space-y-6 overflow-auto pb-4">
        {messages.map((message) => (
          <Message key={message.id} message={message} live={streaming && message.id.startsWith("pending-")} status={message.id.startsWith("pending-") ? status : null} />
        ))}
      </div>
      {waiting ? (
        <button type="button" className="mb-3 text-sm text-accent" onClick={() => void generate()}>
          Obtenir la réponse
        </button>
      ) : null}
      <Composer
        value={value}
        onChange={setValue}
        onSubmit={() => void submit()}
        onStop={() => abort.current?.abort()}
        streaming={streaming}
        disabled={false}
        files={files}
        onPick={(list) => {
          void uploadFiles(list).then((result) => {
            setFiles((current) => [...current, ...result.files].slice(0, 4));
            if (result.error) setError(result.error);
          });
        }}
        onRemove={(id) => setFiles((current) => current.filter((file) => file.id !== id))}
        error={error}
      />
    </div>
  );
}

function Message({ message, live, status }: { message: ChatMessageView; live: boolean; status: string | null }) {
  const mine = message.role === "user";
  return (
    <article className={mine ? "ml-auto max-w-[85%]" : "max-w-full"}>
      {!mine ? (
        <div className="mb-2 flex items-center gap-2 text-sm text-muted">
          <span className={live ? "orb live" : "orb"} />
          {status ?? "Richo"}
        </div>
      ) : null}
      {message.attachments.length > 0 ? (
        <div className="mb-2 flex flex-wrap gap-2">
          {message.attachments.map((file) =>
            file.mime.startsWith("image/") ? (
              // Les fichiers privés passent par une route authentifiée, pas par l'optimiseur d'images.
              // eslint-disable-next-line @next/next/no-img-element
              <img key={file.id} src={`/api/files/${file.id}`} alt={file.name} className="max-h-64 rounded-2xl" />
            ) : (
              <a key={file.id} href={`/api/files/${file.id}`} className="rounded-full bg-white px-3 py-1 text-sm shadow-sm">
                {file.name}
              </a>
            ),
          )}
        </div>
      ) : null}
      {mine ? (
        <p className="glass rounded-[22px] px-4 py-3 whitespace-pre-wrap">{message.content}</p>
      ) : (
        <div className={live && message.content ? "caret" : undefined}>
          {message.content ? <Markdown text={message.content} /> : live ? <div className="skeleton" aria-label="Richo prépare ta réponse"><span /><span /><span /></div> : null}
        </div>
      )}
    </article>
  );
}

