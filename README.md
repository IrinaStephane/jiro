# Jiro

**Les délestages d’Antananarivo, quartier par quartier, en direct.**

« Jiro » veut dire *lumière, courant* en malgache. Les habitants signalent en un geste que le
courant est parti (« tapaka ») ou revenu (« tonga »). Un quartier ne change d’état que
lorsqu’un deuxième habitant confirme. La ville s’allume et s’éteint en temps réel sur une
carte schématique.

> Projet de démonstration. En mode démo, les coupures sont **simulées** et ne décrivent pas
> le réseau réel. Jiro n’est pas affilié à la JIRAMA.

## Démarrer

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

Aucune base à installer : sans `DATABASE_URL`, Jiro utilise PGlite (un vrai PostgreSQL
compilé en WebAssembly) et range ses données dans `.data/`. Au premier lancement, le
simulateur crée 14 jours d’historique.

| Commande         | Rôle                                   |
| ---------------- | -------------------------------------- |
| `pnpm dev`       | Serveur de développement               |
| `pnpm build`     | Build de production                    |
| `pnpm start`     | Serveur de production (`JIRO_SECRET` requis) |
| `pnpm test`      | Tests (Vitest)                         |
| `pnpm lint`      | ESLint                                 |
| `pnpm typecheck` | Vérification TypeScript                |

## Configuration

Tout passe par des variables d’environnement (voir `.env.example`).

| Variable        | Défaut         | Rôle                                                             |
| --------------- | -------------- | ---------------------------------------------------------------- |
| `DATABASE_URL`  | vide           | Chaîne de connexion PostgreSQL. Vide : base PGlite embarquée.    |
| `JIRO_DATA_DIR` | `.data/pglite` | Dossier de la base embarquée.                                    |
| `JIRO_SECRET`   | aucun          | Clé de hachage des identifiants. **Obligatoire en production.**  |
| `JIRO_DEMO`     | `1`            | `1` : le simulateur produit des coupures. `0` : données réelles. |

## Stack

Next.js 16 (App Router, Cache Components, Turbopack) · React 19 · TypeScript · Tailwind CSS 4 ·
PostgreSQL (postgres.js) ou PGlite · Zod · d3-delaunay · Vitest.

## Comment ça marche

### Consensus

Un signalement seul ne change rien : il reste « à confirmer ». L’état bascule quand
**2 déclarants distincts** annoncent le même changement en **moins de 20 minutes**
(`src/lib/consensus.ts`). La bascule est datée du premier signalement. Chaque bascule ouvre
ou ferme une ligne dans la table `outages` ; un index unique partiel garantit qu’un quartier
n’a jamais deux coupures ouvertes.

Toutes les écritures passent par une transaction sous verrou consultatif
(`pg_advisory_xact_lock`) : deux signalements simultanés ne peuvent pas ouvrir deux coupures.

### Anti-abus, sans compte

- Un déclarant est un cookie aléatoire `httpOnly`. La base ne stocke que des empreintes
  HMAC du cookie et de l’adresse IP, jamais les valeurs.
- Limites : un même signalement par quartier toutes les 10 minutes, 10 signalements par
  heure par déclarant, 60 par heure par adresse IP (volontairement large, car les opérateurs
  mobiles placent beaucoup d’abonnés derrière une même adresse).
- Les `POST` venant d’un autre site sont refusés (contrôle de l’en-tête `Origin`).

Limite connue : effacer ses cookies donne une nouvelle identité. La limite par IP borne
l’abus, elle ne l’empêche pas.

### Temps réel

`GET /api/stream` est un flux Server-Sent Events. Une seule boucle par processus lit les
nouveaux événements en base et les diffuse à tous les flux ouverts (`src/server/hub.ts`).
La base reste la source de vérité, donc plusieurs instances du serveur voient les mêmes
événements. Le navigateur reprend où il s’était arrêté grâce à `Last-Event-ID`.

### Simulateur de démo

`src/server/sim.ts` n’a aucun minuteur. À chaque appel, il rejoue le temps écoulé depuis
le dernier appel, par pas de 30 secondes, avec une fonction pseudo-aléatoire déterministe.
Les coupures sont plus fréquentes le soir (17 h – 21 h) et tôt le matin. Tout ce qu’il écrit
porte `source = 'sim'` et s’affiche avec la mention « simulé ».

En démo, un visiteur est seul : personne ne confirmerait son signalement. Un « voisin
simulé » le confirme après quelques secondes, par le même code de consensus qu’un vrai
second déclarant.

### Carte

Une cellule de Voronoï par quartier, calculée à partir de points centraux **approximatifs**.
C’est une carte schématique : les cellules ne sont pas des limites administratives, et les
« zones » sont des regroupements éditoriaux, pas les arrondissements officiels.

## API

| Méthode | Route                 | Rôle                                               |
| ------- | --------------------- | -------------------------------------------------- |
| `GET`   | `/api/quarters`       | État de tous les quartiers et derniers événements  |
| `GET`   | `/api/quarters/:slug` | État, statistiques et historique d’un quartier     |
| `GET`   | `/api/stats`          | Statistiques de la ville sur 7 jours               |
| `GET`   | `/api/stream`         | Flux temps réel (Server-Sent Events)               |
| `POST`  | `/api/reports`        | Signaler : `{ "quarter": "isotry", "kind": "cut" }` (`cut` ou `back`) |

`POST /api/reports` répond `201` avec `outcome` : `pending` (en attente de confirmation),
`flipped` (le quartier a basculé) ou `agrees` (conforme à l’état actuel). Les erreurs ont
la forme `{ "error": { "code", "message" } }` : `400`, `403`, `429` (avec `Retry-After`).

## Structure

```
src/
  app/            pages et routes d’API
  components/     interface (carte, signalement, fil, graphiques)
  lib/            logique pure : consensus, statistiques, temps, carte, quartiers
  server/         base de données, écritures, lectures, simulateur, flux temps réel
tests/            consensus, statistiques, base de données, simulateur
```

## Tests

```bash
pnpm test
```

Les tests de base de données tournent sur PGlite en mémoire. Pour les rejouer sur un vrai
PostgreSQL :

```bash
docker run -d --rm --name jiro-pg -e POSTGRES_PASSWORD=test -p 127.0.0.1:55432:5432 postgres:17
TEST_DATABASE_URL=postgres://postgres:test@127.0.0.1:55432/postgres pnpm test
docker stop jiro-pg
```

Attention : ces tests vident les tables de la base indiquée.

## Déploiement

Sur une plateforme serverless (Vercel par exemple), le disque n’est pas persistant : il faut
un PostgreSQL hébergé. Renseignez `DATABASE_URL` et `JIRO_SECRET`. Le schéma est créé au
premier démarrage.
