#!/usr/bin/env node
// Configuration multiplateforme de Richo (Windows, macOS, Linux).
// Écrit .env.local à la racine du projet. La clé n'est jamais affichée,
// jamais journalisée, et .env.local est déjà bloqué par .gitignore.
//
// Usage :
//   npm run config:node            saisie interactive (clé masquée)
//   npm run config:node -- --dry-run   montre la structure, n'écrit rien
import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import readline from "node:readline";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = join(root, ".env.local");
const dryRun = process.argv.includes("--dry-run");

const DEFAULTS = {
  XINGCHI_BASE_URL: "https://api.xingchiapi.com/v1",
  XINGCHI_MODEL: "gpt-6.1-sol",
  NEXTAUTH_URL: "http://localhost:3000",
};

function readExisting() {
  const values = {};
  if (!existsSync(target)) return values;
  for (const line of readFileSync(target, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m) values[m[1]] = m[2];
  }
  return values;
}

function ask(question, { secret = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    if (secret && process.stdin.isTTY) {
      // Saisie masquée : on réécrit la ligne sans écho des caractères.
      const onData = (char) => {
        const c = char.toString();
        if (c === "\n" || c === "\r" || c === "") {
          process.stdin.removeListener("data", onData);
        } else {
          process.stdout.write("\x1b[2K\x1b[200D" + question);
        }
      };
      process.stdin.on("data", onData);
    }
    rl.question(question, (answer) => {
      rl.close();
      if (secret) process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}

const existing = readExisting();
console.log("Richo — configuration locale");
console.log("La clé reste sur cet ordinateur, dans .env.local. Elle n'est pas envoyée dans le chat.\n");

let apiKey = existing.XINGCHI_API_KEY ?? "";
if (!process.stdin.isTTY && !dryRun) {
  console.log("Entrée non interactive détectée : aucune question posée.");
  console.log("Lancez `npm run config:node` dans un terminal, ou copiez .env.example vers .env.local.");
} else if (!dryRun) {
  const saisie = await ask(
    apiKey ? "Clé API Xingchi (Entrée pour garder l'existante) : " : "Clé API Xingchi : ",
    { secret: true },
  );
  if (saisie) apiKey = saisie;
}

const baseUrl = dryRun
  ? (existing.XINGCHI_BASE_URL ?? DEFAULTS.XINGCHI_BASE_URL)
  : (await ask(`URL de base [${existing.XINGCHI_BASE_URL ?? DEFAULTS.XINGCHI_BASE_URL}] : `)) ||
    existing.XINGCHI_BASE_URL ||
    DEFAULTS.XINGCHI_BASE_URL;
const model = dryRun
  ? (existing.XINGCHI_MODEL ?? DEFAULTS.XINGCHI_MODEL)
  : (await ask(`Modèle [${existing.XINGCHI_MODEL ?? DEFAULTS.XINGCHI_MODEL}] : `)) ||
    existing.XINGCHI_MODEL ||
    DEFAULTS.XINGCHI_MODEL;

const values = {
  ...existing,
  XINGCHI_API_KEY: apiKey,
  XINGCHI_BASE_URL: baseUrl,
  XINGCHI_MODEL: model,
  AUTH_SECRET: existing.AUTH_SECRET || randomBytes(32).toString("base64"),
  NEXTAUTH_URL: existing.NEXTAUTH_URL || DEFAULTS.NEXTAUTH_URL,
};

const lines = [
  "# Généré par scripts/configurer-env.mjs — ne jamais committer ce fichier.",
  ...Object.entries(values).map(([k, v]) => `${k}=${v}`),
  "",
];

if (dryRun) {
  console.log("\n--dry-run : rien n'a été écrit. Structure qui serait écrite dans .env.local :");
  for (const line of lines) {
    console.log(line.replace(/^(XINGCHI_API_KEY|AUTH_SECRET|NEXTAUTH_SECRET|GOOGLE_CLIENT_SECRET)=.+/, "$1=•••masqué•••"));
  }
} else {
  writeFileSync(target, lines.join("\n"), { mode: 0o600 });
  try { chmodSync(target, 0o600); } catch { /* Windows : pas de chmod POSIX */ }
  console.log(`\n.env.local écrit (${apiKey ? "clé Xingchi présente, masquée" : "sans clé Xingchi : le chat dira « Non connecté »"}).`);
  console.log("Lancez ensuite : npm run dev   puis Réglages → Tester.");
}
