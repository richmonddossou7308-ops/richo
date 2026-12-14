# Richo — démarrage dans Cursor (Phase 1)

À garder à côté du prompt maître. Objectif : lancer la Phase 1 sans piège, et savoir reconnaître si Cursor a vraiment livré ou juste fait semblant.

## Avant de coller le prompt — les 2 infos Xingchi (URL reçue le 13 déc. 2026)

1. **Ta clé API** (tu l'as déjà) — elle ne va JAMAIS dans le chat Cursor, ni dans le code. Uniquement dans `.env.local`.
2. **L'URL de base exacte de l'API** : `https://api.xingchiapi.com/v1` — reçue de ta configuration Xingchi et déjà insérée dans le prompt maître. Ta configuration confirme aussi `wire_api = "responses"` (parfait pour les outils), `web_search = "live"` et `image_generation = true` : le prompt impose à Cursor de sonder ces outils natifs au premier lancement. Aucune clé n'était dans la configuration envoyée (`experimental_bearer_token` vide) — parfait, ta clé reste uniquement dans `.env.local`.

## Le fichier `.env.local` à créer quand Cursor le demande

```env
XINGCHI_API_KEY=ta-cle-ici
XINGCHI_BASE_URL=https://api.xingchiapi.com/v1
XINGCHI_MODEL=gpt-6.1-sol
```

- `gpt-6.1-sol` est l'identifiant officiel OpenAI. Si Xingchi l'expose sous un autre nom (alias), Cursor doit le découvrir via `GET {BASE_URL}/models` et te dire le nom réel — c'est imposé dans le prompt.
- Vérifie que `.env.local` est bien dans `.gitignore` avant tout premier commit/push.

## Séquence exacte dans Cursor

1. Cloner le dépôt (il contient déjà l'application) : `git clone https://github.com/richmonddossou7308-ops/richo.git`, puis ouvrir **ce dossier cloné** dans Cursor. Ne pas partir d'un dossier vide.
2. Travailler sur une branche (ex. `audit-blanc-beige`), pas directement sur `main`, et relire le dernier commit avant de pousser pour ne pas écraser le travail en cours.
3. `npm install`, puis `npm run config:node` (ou `npm run config` sous Windows) pour créer `.env.local` avec ta clé — jamais dans le chat.
4. `npm run dev`, ouvrir http://localhost:3000, créer un compte, puis Réglages → Tester pour la sonde Xingchi réelle.
5. Laisser Cursor finir et tester. Ne dire « continue avec la Phase 2 » qu'après la vérification ci-dessous.

## Vérification Phase 1 — les 6 preuves à exiger

- [ ] `npm run dev` démarre sans erreur, le typecheck et le build passent (Cursor te montre les sorties, pas juste « c'est bon »).
- [ ] Le chat répond **en streaming** (le texte arrive progressivement) avec le modèle Xingchi.
- [ ] Réglages > Modèle : le bouton « Tester » appelle `/models` et affiche la **vraie liste** de modèles de ton compte Xingchi, avec l'identifiant exact de GPT-6.1 Sol.
- [ ] La sonde `/responses` a tourné : appel minimal + appel avec un outil factice, résultat affiché. Si Xingchi ne relaie pas `/responses`, Cursor te le dit clairement et propose l'adaptateur — il ne bascule pas en silence sur `chat/completions` (sans outils, Richo serait un chatbot déguisé).
- [ ] Envoi d'une image et d'un PDF dans le chat : acceptés et compris.
- [ ] Aucune clé dans le code, le navigateur ou les logs : demande à Cursor « cherche ma clé dans tout le projet et prouve-moi qu'elle n'est que dans .env.local ».

## Signaux d'alerte — arrête et reviens me voir si…

- Cursor utilise une autre URL de base que `https://api.xingchiapi.com/v1`.
- Il te demande de coller ta clé dans le chat.
- Il branche un fournisseur payant, demande une carte bancaire, ou promet des appels téléphoniques gratuits.
- Il dit « Phase 1 terminée » sans montrer de test réel (streaming, /models, build).
- Le design n'est pas blanc + beige raffiné avec verre dépoli, ou du texte déborde sur téléphone.

## Après la Phase 1

Envoie-moi le rapport de fin de phase de Cursor (ce qui marche, ce qui reste, les variables demandées) : je le relis, je te dis si c'est propre, et je te donne le message exact pour lancer la Phase 2. Même chose à chaque phase — chansons en Phase 6, ClientPlus en Phase 7, connecteurs sociaux (Instagram, Facebook, TikTok…) en Phase 5, tout en fournisseurs 100 % gratuits.
