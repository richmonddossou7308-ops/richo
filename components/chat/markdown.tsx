"use client";

import { useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";

/**
 * Rendu final seulement : texte beau, tableaux, cartes de résultat
 * (document à télécharger, site en aperçu), code propre sur demande.
 */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        components={{
          a({ href, children }) {
            const url = href ?? "";
            if (url.startsWith("/api/files/")) {
              return (
                <a href={url} download className="result-card">
                  <span className="result-card-icon" aria-hidden>↓</span>
                  <span>
                    <strong>{children}</strong>
                    <small>Télécharger le document</small>
                  </span>
                </a>
              );
            }
            if (url.includes("/raw")) {
              return (
                <span className="result-preview">
                  <iframe src={url} title="Aperçu du site" sandbox="allow-scripts" loading="lazy" />
                  <a href={url} target="_blank" rel="noreferrer">Ouvrir le site</a>
                </span>
              );
            }
            return (
              <a href={url} target={url.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                {children}
              </a>
            );
          },
          pre({ children }) {
            return <CodeBlock>{children}</CodeBlock>;
          },
          table({ children }) {
            return (
              <div className="table-wrap">
                <table>{children}</table>
              </div>
            );
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function CodeBlock({ children }: { children: ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="code-block">
      <button
        type="button"
        className="code-copy"
        onClick={(event) => {
          const code = event.currentTarget.parentElement?.querySelector("code")?.textContent ?? "";
          void navigator.clipboard?.writeText(code).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          });
        }}
      >
        {copied ? "Copié" : "Copier"}
      </button>
      <pre>{children}</pre>
    </div>
  );
}
