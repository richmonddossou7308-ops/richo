import "server-only";

import { lineTotal } from "@/lib/clientplus/money";
import {
  actionAllowed,
  addCampaign,
  addMemory,
  addOrder,
  addProduct,
  addProspect,
  audit,
  createShop,
  deleteMemory,
  enabledSkillDocs,
  markSkillUse,
  searchMemory,
  shopOwned,
  shopReport,
} from "@/lib/domain/data";
import { rankSkills } from "@/lib/skills/parse";
import { buildDocument } from "./documents";
import { createSite, writeSiteFile } from "./projects";
import { readPublicPage, searchWeb } from "./web";

export type ToolDef = {
  name: string;
  label: string;
  description: string;
  risk: "low" | "high";
  parameters: Record<string, unknown>;
};

const object = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

export const TOOLS: ToolDef[] = [
  { name: "update_plan", label: "Plan", description: "Affiche le plan en étapes.", risk: "low", parameters: object({ steps: { type: "array", items: { type: "string" } } }, ["steps"]) },
  { name: "web_search", label: "Recherche web", description: "Recherche des sources publiques.", risk: "low", parameters: object({ query: { type: "string" } }, ["query"]) },
  { name: "read_url", label: "Lecture de page", description: "Lit le texte d'une URL publique.", risk: "low", parameters: object({ url: { type: "string" } }, ["url"]) },
  { name: "memory_save", label: "Mémoire", description: "Enregistre un fait, une préférence ou un projet.", risk: "low", parameters: object({ kind: { type: "string" }, content: { type: "string" } }, ["kind", "content"]) },
  { name: "memory_search", label: "Mémoire", description: "Retrouve des souvenirs.", risk: "low", parameters: object({ query: { type: "string" } }, ["query"]) },
  { name: "memory_delete", label: "Effacer un souvenir", description: "Supprime un souvenir par identifiant.", risk: "high", parameters: object({ id: { type: "string" } }, ["id"]) },
  { name: "create_document", label: "Document", description: "Crée un fichier md, txt, csv, pdf, docx, xlsx ou pptx.", risk: "low", parameters: object({ filename: { type: "string" }, kind: { type: "string" }, title: { type: "string" }, body: { type: "string" } }, ["kind", "title", "body"]) },
  { name: "write_site_file", label: "Fichier du site", description: "Écrit un fichier dans un projet de site.", risk: "low", parameters: object({ projectId: { type: "string" }, path: { type: "string" }, content: { type: "string" } }, ["projectId", "path", "content"]) },
  { name: "create_site", label: "Nouveau site", description: "Crée un projet de site vide.", risk: "low", parameters: object({ name: { type: "string" } }, ["name"]) },
  { name: "use_skills", label: "Skills", description: "Choisit les skills les plus pertinentes et les lit.", risk: "low", parameters: object({ query: { type: "string" } }, ["query"]) },
  { name: "shop_create", label: "Boutique", description: "Crée une boutique ClientPlus.", risk: "low", parameters: object({ name: { type: "string" }, city: { type: "string" }, whatsapp: { type: "string" }, hours: { type: "string" } }, ["name"]) },
  { name: "product_add", label: "Produit", description: "Ajoute un produit en FCFA.", risk: "low", parameters: object({ shopId: { type: "string" }, name: { type: "string" }, priceFcfa: { type: "number" }, stock: { type: "number" }, description: { type: "string" } }, ["shopId", "name", "priceFcfa"]) },
  { name: "prospect_add", label: "Prospect", description: "Ajoute un prospect.", risk: "low", parameters: object({ shopId: { type: "string" }, name: { type: "string" }, phone: { type: "string" }, note: { type: "string" } }, ["shopId", "name"]) },
  { name: "order_add", label: "Commande", description: "Enregistre une commande. Le paiement en ligne reste non connecté.", risk: "low", parameters: object({ shopId: { type: "string" }, lines: { type: "string" }, detail: { type: "string" } }, ["shopId", "detail"]) },
  { name: "shop_report", label: "Rapport", description: "Prospects, commandes et chiffre d'affaires.", risk: "low", parameters: object({ shopId: { type: "string" } }, ["shopId"]) },
  { name: "campaign_draft", label: "Brouillon social", description: "Prépare une légende. Ne publie pas.", risk: "low", parameters: object({ shopId: { type: "string" }, network: { type: "string" }, caption: { type: "string" } }, ["shopId", "network", "caption"]) },
  { name: "publish_social", label: "Publication", description: "Publication sur un réseau. Refusée tant qu'aucune API officielle n'est connectée.", risk: "high", parameters: object({ network: { type: "string" }, caption: { type: "string" } }, ["network", "caption"]) },
  { name: "sandbox_run", label: "Sandbox", description: "Exécute du code seulement si Docker est configuré.", risk: "high", parameters: object({ command: { type: "string" } }, ["command"]) },
  { name: "browser_open", label: "Navigateur", description: "Ouvre une page avec Playwright s'il est installé.", risk: "low", parameters: object({ url: { type: "string" } }, ["url"]) },
  { name: "song_generate", label: "Chanson", description: "Génère l'audio si ACE-Step est configuré. Sinon, non connecté.", risk: "low", parameters: object({ title: { type: "string" }, style: { type: "string" }, lyrics: { type: "string" } }, ["title"]) },
  { name: "phone_call", label: "Appel", description: "Appel téléphonique. Aucun fournisseur gratuit n'est branché.", risk: "high", parameters: object({ number: { type: "string" } }, ["number"]) },
];

export function toolSchemas(shape: "flat" | "nested" | null) {
  return TOOLS.map((tool) => {
    const fn = { name: tool.name, description: tool.description, parameters: tool.parameters };
    return shape === "nested" ? { type: "function", function: fn } : { type: "function", ...fn };
  });
}

export async function runTool(userId: string, name: string, args: Record<string, unknown>): Promise<string> {
  const text = (key: string) => (typeof args[key] === "string" ? args[key] : "");
  const num = (key: string) => Number(args[key] ?? 0);
  try {
    if (name === "update_plan") return `Plan reçu : ${JSON.stringify(args.steps ?? []).slice(0, 1500)}`;
    if (name === "web_search") {
      const hits = await searchWeb(text("query"));
      if (hits.length === 0) return "Aucune source renvoyée par le moteur gratuit. Je ne complète pas avec des liens inventés.";
      return hits.map((hit) => `- ${hit.title} — ${hit.url} — ${hit.snippet}`).join("\n");
    }
    if (name === "read_url") {
      const page = await readPublicPage(text("url"));
      return `Source : ${page.url}\n${page.text}`;
    }
    if (name === "memory_save") {
      const id = await addMemory(userId, text("kind") || "fait", text("content"));
      return `Souvenir enregistré (${id}).`;
    }
    if (name === "memory_search") {
      const rows = await searchMemory(userId, text("query"));
      if (rows.length === 0) return "Aucun souvenir correspondant.";
      return rows.map((row) => `${row.id} [${row.kind}] ${row.content}`).join("\n");
    }
    if (name === "memory_delete") {
      await deleteMemory(userId, text("id"));
      await audit(userId, "memory_delete", text("id"));
      return "Souvenir supprimé.";
    }
    if (name === "create_document") {
      const file = await buildDocument(userId, { filename: text("filename") || "document", kind: text("kind"), title: text("title"), body: text("body") });
      return `Document créé : ${file.filename}. Téléchargement : /api/files/${file.id}`;
    }
    if (name === "create_site") return createSite(userId, text("name") || "Site");
    if (name === "write_site_file") return writeSiteFile(userId, text("projectId"), text("path"), text("content"));
    if (name === "use_skills") {
      const docs = await enabledSkillDocs(userId);
      const ranked = rankSkills(text("query"), docs).slice(0, 6);
      if (ranked.length === 0) return "Aucune skill indexée ne correspond. L'utilisateur peut en importer depuis le dossier skills/.";
      for (const item of ranked) await markSkillUse(userId, item.skill.name);
      return ranked.map((item) => `Skill ${item.skill.name} : ${item.skill.description}\n${item.skill.body.slice(0, 2500)}`).join("\n\n");
    }
    if (name === "shop_create") {
      const id = await createShop(userId, { name: text("name"), city: text("city"), whatsapp: text("whatsapp"), hours: text("hours") });
      return `Boutique créée : ${id}`;
    }
    if (name === "product_add") {
      if (!(await shopOwned(userId, text("shopId")))) return "Boutique introuvable.";
      const id = await addProduct(text("shopId"), { name: text("name"), priceFcfa: num("priceFcfa"), stock: num("stock"), description: text("description") });
      return `Produit ajouté : ${id}`;
    }
    if (name === "prospect_add") {
      if (!(await shopOwned(userId, text("shopId")))) return "Boutique introuvable.";
      const id = await addProspect(text("shopId"), { name: text("name"), phone: text("phone"), note: text("note") });
      return `Prospect ajouté : ${id}`;
    }
    if (name === "order_add") {
      if (!(await shopOwned(userId, text("shopId")))) return "Boutique introuvable.";
      const total = lineTotal([{ priceFcfa: num("totalFcfa"), quantity: 1 }]);
      const id = await addOrder(text("shopId"), { totalFcfa: total, detail: text("detail") || text("lines") });
      return `Commande enregistrée : ${id}, total ${total} FCFA. Paiement Mobile Money : Non connecté.`;
    }
    if (name === "shop_report") {
      if (!(await shopOwned(userId, text("shopId")))) return "Boutique introuvable.";
      const report = await shopReport(text("shopId"));
      return `Prospects : ${report.prospects}. Commandes : ${report.orders}. Chiffre d'affaires encaissé : ${report.revenue} FCFA.`;
    }
    if (name === "campaign_draft") {
      if (!(await shopOwned(userId, text("shopId")))) return "Boutique introuvable.";
      const id = await addCampaign(text("shopId"), text("network"), text("caption"));
      return `Brouillon ${id} pour ${text("network")}. Rien n'a été publié.`;
    }
    if (name === "publish_social") return "Non connecté : aucune API officielle de réseau social n'est branchée. Le brouillon reste en attente.";
    if (name === "sandbox_run") {
      if (process.env.SANDBOX_DOCKER !== "1") return "Non connecté : le sandbox Docker n'est pas activé (SANDBOX_DOCKER=1). Le code n'a pas été exécuté sur la machine.";
      return "Docker est marqué activé, mais l'exécution distante n'est pas lancée dans ce processus tant que le démon n'a pas répondu.";
    }
    if (name === "browser_open") {
      if (process.env.PLAYWRIGHT_ENABLED !== "1") return "Non connecté : Playwright n'est pas activé (PLAYWRIGHT_ENABLED=1). Aucune page n'a été ouverte.";
      return "Playwright est marqué activé. L'ouverture réelle exige le paquet installé sur le serveur.";
    }
    if (name === "song_generate") {
      if (!process.env.ACE_STEP_URL?.trim()) return "Non connecté : aucun générateur musical (ACE_STEP_URL). Les paroles peuvent être écrites dans la réponse, l'audio non.";
      return "ACE-Step est configuré, mais cet appel n'a pas encore reçu de fichier audio du serveur.";
    }
    if (name === "phone_call") return "Non connecté : il n'existe pas de fournisseur d'appel téléphonique gratuit branché. Aucun appel n'a été passé.";
    return "Outil inconnu.";
  } catch (error) {
    return error instanceof Error ? error.message : "L'outil a échoué.";
  }
}

export function toolRisk(name: string) {
  return TOOLS.find((tool) => tool.name === name)?.risk ?? "high";
}

export function toolLabel(name: string) {
  return TOOLS.find((tool) => tool.name === name)?.label ?? name;
}

export async function needsApproval(userId: string, name: string) {
  if (toolRisk(name) !== "high") return false;
  return !(await actionAllowed(userId, name));
}
