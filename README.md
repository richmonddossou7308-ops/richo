# Richo

Agent personnel. Le socle, l'agent, les skills, les documents, les projets, ClientPlus et les écrans de connexion sont en place.

Ce qui agit vraiment : conversation, plan, recherche DuckDuckGo ou SearXNG, lecture d'URL publique, mémoire, documents, sites statiques, skills du dossier `skills/`, boutique, prospects et commandes.

Ce qui reste « Non connecté » tant que la variable n'est pas remplie : audio (`ACE_STEP_URL`), Docker (`SANDBOX_DOCKER=1`), Playwright (`PLAYWRIGHT_ENABLED=1`), réseaux sociaux, paiement, appels téléphoniques.

## Installation

```bash
npm install
```

**Clé API (local uniquement, jamais dans le chat)** — multiplateforme (Windows, macOS, Linux), saisie masquée :

```bash
npm run config:node
```

Sous Windows, le formulaire graphique reste disponible : `npm run config`. Aperçu sans écriture : `npm run config:node -- --dry-run`.

Le script écrit `.env.local` sur cette machine (déjà dans `.gitignore`). Vous pouvez aussi copier `.env.example` vers `.env.local` à la main.

```bash
npm run dev
```

Ouvrez http://localhost:3000, créez un compte, puis Réglages → Tester.

## Variables

| Variable | Rôle |
| --- | --- |
| `XINGCHI_API_KEY` | Clé du serveur. Sans elle, le chat affiche « Non connecté ». |
| `XINGCHI_BASE_URL` | `https://api.xingchiapi.com/v1` |
| `XINGCHI_MODEL` | `gpt-6.1-sol`, sauf si la liste réelle de `/models` montre un autre identifiant. |
| `XINGCHI_ACTOR_AUTHORIZATION` | Optionnel. Vide par défaut. Envoyé seulement si la sonde prouve qu'il est nécessaire. |
| `XINGCHI_INPUT_USD_PER_MILLION` | Optionnel. Sans les deux tarifs, Richo compte les jetons et le dit. |
| `XINGCHI_OUTPUT_USD_PER_MILLION` | Optionnel, avec le précédent. |
| `AUTH_SECRET` ou `NEXTAUTH_SECRET` | Secret de session. Obligatoire en production. En développement, un secret temporaire est utilisé et signalé dans Réglages. |
| `NEXTAUTH_URL` | `http://localhost:3000` en local. |
| `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` | Les deux, ou le bouton Google reste « Non connecté ». |
| `DATABASE_URL` | Vide : base Postgres locale dans `data/pglite`. Renseignée : Postgres externe. |

## Commandes

```bash
npm run dev
npm run config:node
npm run typecheck
npm test
npm run lint
npm run build
```

Le workflow `.github/workflows/ci.yml` lance typecheck, tests, lint et build à chaque push sur `main`.

## Phase 1 — ce qui répond

- Inscription, connexion, suppression du compte.
- Conversation en streaming, arrêt en cours de réponse, historique, dossiers, recherche.
- Images, PDF, texte. Le PDF est lu comme du texte extrait.
- Réglages : test réel de `/models`, de `/responses`, d'un outil factice, de la température et du schéma des outils natifs.

Détail technique : `ARCHITECTURE.md`. Fournisseurs : `PROVIDERS.md`.
