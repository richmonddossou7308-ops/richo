"use client";

import { ArrowUp, FileText, ImageIcon, Mic, Paperclip, Square } from "lucide-react";
import { useRef } from "react";

export type PendingFile = { id: string; name: string; mime: string; size: number };

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  streaming,
  disabled,
  files,
  onPick,
  onRemove,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  streaming: boolean;
  disabled: boolean;
  files: PendingFile[];
  onPick: (list: FileList) => void;
  onRemove: (id: string) => void;
  error: string | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const canSend = !disabled && !streaming && (value.trim().length > 0 || files.length > 0);

  return (
    <form
      className="glass rounded-[24px] p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (streaming) onStop();
        else if (canSend) onSubmit();
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        if (event.dataTransfer.files.length > 0) onPick(event.dataTransfer.files);
      }}
    >
      {files.length > 0 ? (
        <ul className="mb-2 flex flex-wrap gap-2">
          {files.map((file) => (
            <li key={file.id} className="flex max-w-full items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-sm">
              {file.mime.startsWith("image/") ? <ImageIcon size={14} /> : <FileText size={14} />}
              <span className="truncate">{file.name}</span>
              <button type="button" onClick={() => onRemove(file.id)} aria-label={`Retirer ${file.name}`}>×</button>
            </li>
          ))}
        </ul>
      ) : null}
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            if (canSend) onSubmit();
          }
        }}
        rows={2}
        placeholder="Écrire à Richo…"
        className="max-h-48 w-full resize-none bg-transparent px-2 py-1 text-base outline-none placeholder:text-muted"
        disabled={disabled || streaming}
      />
      {error ? <p className="px-2 pb-2 text-sm text-red-700">{error}</p> : null}
      <div className="flex items-center gap-2">
        <input
          ref={input}
          type="file"
          className="hidden"
          accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown,text/csv,.md,.csv,.json"
          multiple
          onChange={(event) => {
            if (event.target.files) onPick(event.target.files);
            event.target.value = "";
          }}
        />
        <button type="button" className="grid h-11 w-11 place-items-center rounded-full hover:bg-black/5" onClick={() => input.current?.click()} aria-label="Joindre un fichier" disabled={disabled || streaming}>
          <Paperclip size={18} />
        </button>
        <button type="button" disabled className="grid h-11 w-11 place-items-center rounded-full opacity-40" title="Conversation vocale non connectée (phase 6)." aria-label="Voix non connectée">
          <Mic size={18} />
        </button>
        <span className="ml-auto" />
        {streaming ? (
          <button type="button" onClick={onStop} className="btn-accent inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm" aria-label="Arrêter">
            <Square size={14} /> Arrêter
          </button>
        ) : (
          <button type="submit" disabled={!canSend} className="btn-accent grid h-11 w-11 place-items-center rounded-full disabled:opacity-40" aria-label="Envoyer">
            <ArrowUp size={18} />
          </button>
        )}
      </div>
    </form>
  );
}

export async function uploadFiles(list: FileList): Promise<{ files: PendingFile[]; error: string | null }> {
  const files: PendingFile[] = [];
  for (const file of Array.from(list).slice(0, 4)) {
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/api/upload", { method: "POST", body });
    const data = (await response.json().catch(() => ({}))) as { error?: string; id?: string; name?: string; mime?: string; size?: number };
    if (!response.ok || !data.id || !data.name || !data.mime || typeof data.size !== "number") {
      return { files, error: data.error ?? "Le fichier n'a pas pu être envoyé." };
    }
    files.push({ id: data.id, name: data.name, mime: data.mime, size: data.size });
  }
  return { files, error: null };
}
