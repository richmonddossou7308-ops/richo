import "server-only";

import dns from "node:dns/promises";
import { assertPublicHttpUrl, isPrivateIp } from "@/lib/security/url";

export type SearchHit = { title: string; url: string; snippet: string };

export async function searchWeb(query: string): Promise<SearchHit[]> {
  const searx = process.env.SEARXNG_URL?.trim();
  if (searx) {
    const url = new URL("/search", searx.endsWith("/") ? searx : `${searx}/`);
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(`SearXNG a répondu ${response.status}.`);
    const payload = (await response.json()) as { results?: Array<{ title?: string; url?: string; content?: string }> };
    return (payload.results ?? []).slice(0, 6).map((item) => ({
      title: item.title || "Sans titre",
      url: item.url || "",
      snippet: item.content || "",
    })).filter((item) => item.url);
  }
  const url = new URL("https://api.duckduckgo.com/");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("no_html", "1");
  const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`La recherche a répondu ${response.status}.`);
  const payload = (await response.json()) as {
    AbstractText?: string;
    AbstractURL?: string;
    Heading?: string;
    RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
  };
  const hits: SearchHit[] = [];
  if (payload.AbstractURL) {
    hits.push({ title: payload.Heading || query, url: payload.AbstractURL, snippet: payload.AbstractText || "" });
  }
  for (const topic of payload.RelatedTopics ?? []) {
    if (topic.FirstURL) hits.push({ title: topic.Text?.slice(0, 80) || topic.FirstURL, url: topic.FirstURL, snippet: topic.Text || "" });
  }
  return hits.slice(0, 6);
}

export async function readPublicPage(input: string) {
  const url = assertPublicHttpUrl(input);
  const looked = await dns.lookup(url.hostname);
  if (isPrivateIp(looked.address)) throw new Error("Adresse privée refusée.");
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(12_000),
    headers: { "User-Agent": "Richo/0.2" },
  });
  if (response.status >= 300 && response.status < 400) throw new Error("Redirection non suivie.");
  if (!response.ok) throw new Error(`La page a répondu ${response.status}.`);
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("text") && !type.includes("json") && !type.includes("xml")) throw new Error("Ce n'est pas une page texte.");
  const raw = (await response.text()).slice(0, 200_000);
  const text = raw
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 8_000);
  return { url: url.toString(), text: text || "La page n'a pas fourni de texte." };
}
