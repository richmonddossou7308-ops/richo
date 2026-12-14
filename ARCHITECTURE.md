# Architecture — Phase 1

Richo est une application Next.js (App Router). Cette phase livre le socle : identité visuelle, compte, conversation en streaming et réglages du modèle. Les outils, skills, navigateur, studio et ClientPlus ne sont pas simulés : leurs écrans disent la phase où ils arriveront.

## Choix

- **Next.js 16, React 19, TypeScript strict, Tailwind 4.** Les primitives de bouton suivent le schéma shadcn (cva, `cn`, Radix Slot).
- **Auth.js v4** (`next-auth` 4.24.15), session JWT. E-mail et mot de passe tout de suite. Google seulement si `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` sont tous les deux présents.
- **Drizzle** décrit le schéma Postgres. Sans `DATABASE_URL`, le serveur ouvre **PGlite** dans `data/pglite` (Postgres WASM, fichier local, gratuit). Avec `DATABASE_URL`, le même schéma passe par `node-postgres`.
- **Xingchi** est le seul cerveau. Le client unique est `lib/ai/xingchi.ts`. Il parle d'abord à `POST /responses`. `chat/completions` n'est utilisé que si `/responses` répond 404, et jamais pour des outils : l'interface le dit.
- **Streaming** par Server-Sent Events. Le navigateur reçoit le texte au fil de l'eau, un état court (« Richo écrit… », ou un résumé), jamais la chaîne de pensée brute.
- **Fichiers** sur le disque du serveur, `data/uploads/{utilisateur}/{id}`. Le type est reconnu aux octets, pas seulement au nom. Les PDF sont extraits en texte ; si l'extraction échoue, Richo le dit.
- **Secrets** uniquement dans l'environnement, lus côté serveur. Les journaux passent par `redact()`.

## Données

`users`, `folders`, `conversations`, `messages`, `uploads`, `user_settings`, `provider_probes`.

Une conversation appartient à un utilisateur. Chaque requête filtre par cet identifiant. La sonde Xingchi est globale : la clé est celle du serveur, pas une clé par compte. Les jetons d'usage sont stockés sur le message assistant.

## Flux d'un message

1. Le fichier, s'il y en a un, est envoyé à `POST /api/upload`.
2. `POST /api/conversations` crée la conversation et le message utilisateur (texte tapé + texte extrait des fichiers).
3. La page ouvre `/c/{id}` et appelle `POST /api/chat`.
4. Le serveur relit l'historique (30 derniers messages), joint l'image du dernier message si elle fait moins de 4 Mo, et ouvre le flux Xingchi.
5. Le texte est renvoyé en SSE puis enregistré, y compris si l'utilisateur arrête en cours de route.

La température n'est envoyée que si une sonde a prouvé que le modèle l'accepte. Le raisonnement est `low | medium | high | xhigh | max`. L'en-tête `x-openai-actor-authorization` n'est envoyé que si la sonde a montré qu'il était nécessaire, et sa valeur vient de `XINGCHI_ACTOR_AUTHORIZATION`.

## Fournisseur

L'interface `streamChat` est le point d'entrée. Un autre fournisseur pourra l'implémenter plus tard sans réécrire l'écran de conversation. Rien d'autre n'est branché dans cette phase.

## Agent

`lib/agent/run.ts` boucle sur `completeTurn` (`POST /responses` avec outils). Si l'API refuse les outils ou si la sonde est en mode dégradé, Richo répond en texte et le dit. Les actions à risque élevé attendent `POST /api/approvals`.

Les skills du dossier `skills/` sont indexées par utilisateur et choisies par recherche plein texte, trois à six au plus dans le prompt. Les embeddings ne sont pas branchés.

Les sites sont des fichiers dans `data/projects`. L'aperçu et le ZIP lisent ces fichiers. Docker, Playwright, l'audio et les réseaux sociaux restent éteints tant que leur variable d'environnement n'est pas posée.
