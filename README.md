# Richo

Agent IA personnel très intelligent, du niveau d'expérience de Muse AI / Manus AI :
discussion, raisonnement, planification, outils, navigation Internet, code, création
de sites web, documents, images, vidéos, chansons complètes, appels vocaux par
Internet, connecteurs (Instagram, Facebook, TikTok, Gmail…) et module ClientPlus
« machine à clients » pour commerces d'Afrique francophone.

- **Cerveau** : GPT-6.1 Sol (`gpt-6.1-sol`) via l'API Xingchi, API Responses
  (`https://api.xingchiapi.com/v1`) — les appels d'outils exigent `/responses`.
- **Skills** : 10 000+ skills retrouvées par recherche sémantique (3 à 8 injectées
  par tâche, jamais toutes dans le prompt).
- **Fournisseurs 100 % gratuits** (0 €, sans carte, quotas affichés, chaînes de
  secours) — seule exception : la clé Xingchi, dans `.env.local` uniquement.
- **Design** : blanc pur, glassmorphism dépoli, ultra motion design, fil
  d'activité en direct façon réseau social pendant que Richo travaille.

## Démarrage

1. Lire `docs/DEMARRAGE-PHASE1.md`.
2. Coller le contenu de `PROMPT-CURSOR.txt` dans Cursor (dossier vide) et
   construire phase par phase (8 phases, chacune vérifiée avant la suivante).
3. Créer `.env.local` à partir de `.env.example` — ne jamais committer de clé.

## État

Phase 0 — prompt maître et kit de démarrage prêts. Phase 1 (socle vivant :
design, auth, chat en streaming Xingchi, historique) à construire.
