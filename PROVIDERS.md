# Fournisseurs

Règle : 0 €, sans carte bancaire, sauf la clé Xingchi que le propriétaire du déploiement fournit lui-même. Aucun fournisseur payant n'est branché. Un écran « Non connecté » n'est pas un service.

Les conditions ci-dessous sont celles constatées au moment de l'écriture. Si elles changent, le fournisseur sort de la chaîne.

## Branché

| Rôle | Fournisseur | Prix | Notes |
| --- | --- | --- | --- |
| Cerveau | Xingchi, API compatible OpenAI, base `https://api.xingchiapi.com/v1` | La clé est la vôtre. Richo ne connaît pas le tarif officiel. | `GET /models`, puis `POST /responses`. `chat/completions` seulement si `/responses` est absent, et sans outils. L'estimation en dollars n'apparaît que si vous renseignez vos tarifs dans l'environnement. |
| Base locale | PGlite 0.6 | 0 €, fichier dans `data/` | Utilisée quand `DATABASE_URL` est vide. |
| Base distante | Postgres (Supabase, Neon, ou autre) | Selon le palier que vous choisissez. Rien n'est activé par défaut. | Uniquement si `DATABASE_URL` est rempli. |
| Auth | Auth.js, compte e-mail dans la base | 0 € | Google seulement si vous créez vous-même une application OAuth. |

| Recherche | DuckDuckGo Instant Answer, ou SearXNG si `SEARXNG_URL` est défini | 0 € | Les liens renvoyés sont ceux de l'API. S'il n'y en a pas, Richo le dit. |
| Documents | pdf-lib, docx, exceljs, pptxgenjs | 0 €, local | Fichiers créés sur le serveur. |
| Sites | Fichiers statiques + ZIP | 0 €, local | Pas d'exécution de code sans Docker. |

## Pas branché

Navigateur Playwright, sandbox Docker, audio ACE-Step, vidéo, voix, appels, réseaux sociaux, paiement Mobile Money, embeddings. Chacun s'affiche « Non connecté » tant que sa variable n'est pas définie. Aucun n'est simulé.

## Quotas

Aucun quota tiers n'est affiché, parce qu'aucun de ces services n'est connecté. L'écran Réglages montre les jetons réellement renvoyés par Xingchi pour les conversations de ce compte.
