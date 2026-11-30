# Authentification serveur

Ce document décrit le module d'authentification du backend : connexion, session, déconnexion, identité de l'utilisateur courant et permissions par rôle. Il complète [`ARCHITECTURE_BACKEND.md`](ARCHITECTURE_BACKEND.md) et [`ROLES_ET_PERMISSIONS.md`](ROLES_ET_PERMISSIONS.md).

## 1. Vue d'ensemble

Le frontend actuel utilise encore une connexion statique (`src/lib/static-auth.ts`). Les routes ci-dessous constituent la connexion serveur : elles s'appuient sur les comptes PostgreSQL et la table `account_sessions`. Elles ne sont pas encore branchées sur l'interface.

| Fichier                                             | Rôle                                                                                                              |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `src/app/api/v1/auth/sign-in/route.ts`              | `POST` connexion (transport HTTP uniquement)                                                                      |
| `src/app/api/v1/auth/sign-out/route.ts`             | `POST` déconnexion                                                                                                |
| `src/app/api/v1/me/route.ts`                        | `GET` utilisateur courant                                                                                         |
| `backend/modules/auth/auth.service.ts`              | Logique métier : `signIn`, `signOut`, `requireActor`, `revalidateActor`, `revokeSessions`, `purgeExpiredSessions` |
| `backend/modules/auth/auth.repository.ts`           | Requêtes Prisma sur les comptes et les sessions                                                                   |
| `backend/modules/auth/auth.dto.ts`                  | Schémas Zod d'entrée, type `Actor`, sorties publiques                                                             |
| `backend/modules/auth/password.ts`                  | Vérification scrypt (format identique au seed)                                                                    |
| `backend/modules/auth/session.ts`                   | Jeton, empreinte SHA-256, cookie                                                                                  |
| `backend/modules/auth/permissions.ts`               | Capacités par rôle, `requireCapability`                                                                           |
| `backend/modules/auth/rate-limit.ts`                | Limitation des échecs de connexion (en mémoire)                                                                   |
| `backend/http/handler.ts`                           | `publicHandler` et `protectedHandler`                                                                             |
| `backend/http/response.ts`                          | Réponses de succès et d'erreur                                                                                    |
| `backend/db/transaction.ts`                         | Transaction commune avec verrou global                                                                            |
| `backend/config/env.ts`, `backend/shared/errors.ts` | Configuration et erreurs applicatives                                                                             |
| `backend/jobs/maintenance.ts`                       | Purge des sessions expirées                                                                                       |

Séparation des couches : les routes ne contiennent aucune logique métier, les services n'écrivent pas de requête Prisma, les repositories ne prennent aucune décision métier.

## 2. Configuration

Variables lues par `backend/config/env.ts`. Toutes ont une valeur par défaut ; seule `APP_ORIGIN` figure dans `.env.example`.

| Variable                 | Défaut                  | Rôle                                                                                                                             |
| ------------------------ | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `APP_ORIGIN`             | `http://localhost:3000` | Origine exacte acceptée pour les écritures. Une origine en `https` active l'attribut `Secure` et le préfixe `__Host-` du cookie. |
| `SESSION_TTL_SECONDS`    | `43200` (12 h)          | Durée absolue d'une session, sans renouvellement glissant.                                                                       |
| `LOGIN_MAX_ATTEMPTS`     | `5`                     | Échecs tolérés par compte et par fenêtre.                                                                                        |
| `LOGIN_IP_MAX_ATTEMPTS`  | `30`                    | Échecs tolérés par IP (actif seulement avec `TRUST_PROXY=true`).                                                                 |
| `LOGIN_WINDOW_SECONDS`   | `900`                   | Durée de la fenêtre de comptage et du blocage.                                                                                   |
| `SCRYPT_MAX_CONCURRENCY` | `2`                     | Dérivations scrypt simultanées (≈ 128 Mio chacune).                                                                              |
| `TRUST_PROXY`            | `false`                 | À mettre à `true` uniquement derrière un reverse proxy de confiance qui renseigne `X-Forwarded-For`.                             |

En production, `APP_ORIGIN` doit être en `https`. Une valeur invalide provoque une erreur 500 dès le premier appel : corriger la variable puis relancer le serveur.

## 3. Contrat des routes

Toutes les réponses portent `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff` et `X-Request-Id`. Succès : `{ "data": ... }`. Erreur : `{ "error": { "code", "message", "requestId" } }`.

### `POST /api/v1/auth/sign-in`

En-têtes obligatoires : `Content-Type: application/json` et `Origin` égal à `APP_ORIGIN`. Corps strict (tout champ inconnu est refusé, 16 Kio maximum) :

```json
{ "email": "admin@comite.test", "password": "…" }
```

L'e-mail est normalisé (espaces retirés, minuscules). Le mot de passe est limité à 1 024 octets et n'est jamais modifié.

Succès `200` : le jeton n'apparaît **que** dans le cookie, jamais dans le corps.

```json
{
  "data": {
    "user": {
      "id": "…",
      "email": "admin@comite.test",
      "firstName": "…",
      "lastName": "…",
      "role": "ADMIN",
      "member": null,
      "capabilities": [
        "accounts.administer",
        "agenda.readValidated",
        "audit.read",
        "notifications.self",
        "profile.self"
      ]
    },
    "expiresAt": "2026-11-29T21:30:14.000Z"
  }
}
```

### `POST /api/v1/auth/sign-out`

Supprime la session présentée et efface le cookie. Réponse `204` sans contenu. L'opération est idempotente : sans cookie ou avec un jeton inconnu, la réponse est aussi `204`. L'origine est contrôlée comme pour toute écriture.

### `GET /api/v1/me`

Retourne l'objet `user` ci-dessus. Le compte et la session sont relus en base à chaque appel : une désactivation de compte, une expiration ou une révocation prennent effet immédiatement.

### Codes d'erreur

| HTTP | `code`                   | Cause                                                                                |
| ---- | ------------------------ | ------------------------------------------------------------------------------------ |
| 400  | `VALIDATION_ERROR`       | Données invalides ou champ inconnu (le détail liste les chemins, jamais les valeurs) |
| 400  | `MALFORMED_JSON`         | Corps JSON illisible                                                                 |
| 401  | `INVALID_CREDENTIALS`    | Mot de passe incorrect, compte inconnu ou inactif (message identique)                |
| 401  | `UNAUTHENTICATED`        | Session absente, invalide, expirée ou révoquée (le cookie périmé est effacé)         |
| 403  | `ORIGIN_FORBIDDEN`       | En-tête `Origin` absent ou différent de `APP_ORIGIN`                                 |
| 403  | `FORBIDDEN`              | Rôle sans la capacité requise                                                        |
| 413  | `PAYLOAD_TOO_LARGE`      | Corps supérieur à la limite                                                          |
| 415  | `UNSUPPORTED_MEDIA_TYPE` | `Content-Type` différent de `application/json`                                       |
| 429  | `TOO_MANY_ATTEMPTS`      | Trop d'échecs de connexion ; l'en-tête `Retry-After` indique l'attente en secondes   |
| 503  | `SERVICE_BUSY`           | File de vérification de mot de passe saturée                                         |
| 500  | `INTERNAL_ERROR`         | Erreur interne (le journal contient le `requestId`, jamais de secret)                |

## 4. Sécurité

- **Jeton de session :** 32 octets aléatoires encodés en Base64URL. Seul le SHA-256 hexadécimal minuscule est stocké dans `account_sessions.token_hash` ; une fuite de la base ne donne aucun jeton utilisable.
- **Cookie :** `comite_session` (ou `__Host-comite_session` en HTTPS), `HttpOnly`, `SameSite=Lax`, `Path=/`, sans `Domain`, `Secure` en HTTPS. Durée absolue de 12 h.
- **Mot de passe :** format `scrypt$ln=17,r=8,p=1$<sel>$<empreinte>`, comparaison en temps constant. Un compte inconnu déclenche un calcul factice pour que le temps de réponse ne révèle pas l'existence du compte. Les dérivations sont limitées en parallèle et sortent des transactions.
- **Origine :** toute écriture (`POST`, `PUT`, `PATCH`, `DELETE`) exige un en-tête `Origin` identique à `APP_ORIGIN`. Cette vérification précède la lecture du corps et l'accès à la base.
- **Limitation des tentatives :** blocage par compte (et par IP derrière un proxy de confiance) après `LOGIN_MAX_ATTEMPTS` échecs. Les adresses inexistantes comptent aussi, pour ne pas révéler quels comptes existent.
- **Création de session :** sous le verrou global des mutations, le compte, son état et son hash sont relus avant l'insertion. Une désactivation ou un changement de mot de passe survenu pendant la vérification annule la connexion.
- **Messages génériques :** aucun détail ne distingue un mot de passe faux d'un compte inconnu ou inactif.

## 5. Permissions

Les capacités décrivent ce qu'un **rôle** peut tenter. Les règles d'objet (état de la réunion, propriétaire, mandat, présence, visibilité) restent dans les services métier de chaque module.

| Capacité                             | ADMIN | PRÉSIDENT | SECRÉTAIRE | ARCHIVISTE | MEMBRE |
| ------------------------------------ | :---: | :-------: | :--------: | :--------: | :----: |
| `accounts.administer`                |   ✓   |           |            |            |        |
| `meetings.manage`                    |       |           |     ✓      |            |        |
| `meetings.run`                       |       |     ✓     |            |            |        |
| `attendance.manage`                  |       |     ✓     |     ✓      |            |        |
| `agenda.readValidated`               |   ✓   |     ✓     |     ✓      |     ✓      |   ✓    |
| `agenda.readProposals`               |       |     ✓     |     ✓      |            |   ✓    |
| `agenda.propose`                     |       |     ✓     |     ✓      |            |   ✓    |
| `agenda.review`                      |       |     ✓     |            |            |        |
| `decisions.manage`                   |       |     ✓     |            |            |        |
| `ballots.vote`                       |       |     ✓     |     ✓      |            |   ✓    |
| `actions.manage`                     |       |     ✓     |     ✓      |            |        |
| `actions.updateOwnStatus`            |       |     ✓     |     ✓      |            |   ✓    |
| `documents.manage`                   |       |           |     ✓      |            |        |
| `minutes.draft`                      |       |           |     ✓      |            |        |
| `minutes.review`                     |       |     ✓     |            |            |        |
| `archives.archive`                   |       |           |            |     ✓      |        |
| `audit.read`                         |   ✓   |           |            |            |        |
| `profile.self`, `notifications.self` |   ✓   |     ✓     |     ✓      |     ✓      |   ✓    |

Volontairement absents : consulter les choix nominatifs d'autrui, supprimer un document de bibliothèque, modifier ou supprimer un événement d'audit.

**Point à confirmer :** `ROLES_ET_PERMISSIONS.md` prévoit que le président et le secrétaire peuvent enregistrer une décision ; la matrice confirmée d'`ARCHITECTURE_BACKEND.md` (§ 4.2) réserve `decisions.manage` au président. L'implémentation suit l'architecture.

Le suppléant est un `MEMBER` dont le mandat est de type suppléant : son droit de voter dépend de son mandat et de la présence du titulaire, vérifiés par le module des scrutins, pas par l'authentification.

## 6. Utiliser l'authentification dans un nouveau module

Route protégée :

```ts
import { protectedHandler } from "@backend/http/handler"

import { createMeeting } from "@backend/modules/meetings/meetings.service"

export const POST = protectedHandler(
  { capability: "meetings.manage", body: createMeetingSchema },
  async ({ actor, body }) => ({
    status: 201,
    data: await createMeeting(actor, body),
  })
)
```

`protectedHandler` vérifie dans l'ordre : origine (écritures), session, compte actif, capacité du rôle, puis lit et valide le corps. L'identité (`actor`) vient toujours de la session, jamais du corps de la requête.

Écriture en base :

```ts
await runInCommitteeTransaction(async (tx) => {
  const current = await revalidateActor(tx, actor) // session et rôle toujours valides
  requireCapability(current, "meetings.manage")
  // … règles d'objet, écritures, audit et notifications dans la même transaction
})
```

Modification d'un compte (mot de passe, rôle, lien membre, désactivation) : appeler `revokeSessions(tx, accountId)` dans la même transaction.

## 7. Maintenance

```bash
pnpm jobs:maintenance
```

Supprime par lots les sessions expirées et affiche un compte rendu JSON (`ranAt`, `expiredSessionsDeleted`). À exécuter périodiquement (par exemple chaque minute via cron ou une boucle Compose). Une session expirée est déjà refusée à l'authentification : la purge ne sert qu'à garder la table petite.

## 8. Tests

**Automatisés** — `pnpm test:backend` (31 tests). La suite crée une base PostgreSQL vierge et dédiée via `tests/database/environment.ts`, rejoue les migrations, charge le seed, puis appelle les routes avec des objets `Request`. Elle ne touche jamais à la base de développement. Prérequis : ceux de `docs/database/TESTS_BDD.md` (Docker démarré, base de contrôle `comite_scientifique_test`, `TEST_DATABASE_URL` dans `.env`).

Couverture : compatibilité du hash avec le seed, cookie et session hachée, réponses génériques, validation et limites du corps, origine, limitation des tentatives, concurrence, expiration, désactivation, déconnexion, révocation, purge, matrice des capacités des sept comptes de démonstration, `protectedHandler` (401, 403, 200), cookie HTTPS.

**Manuels** — la collection Postman `qa/postman/auth.postman_collection.json` (variable `password` à renseigner en valeur courante, serveur sur le port 3000) ou les appels `curl` suivants :

```bash
PASS=$(grep '^SEED_DEMO_PASSWORD=' .env | cut -d= -f2-)
curl -i -c jar.txt -H "Content-Type: application/json" -H "Origin: http://localhost:3000" \
  -d "{\"email\":\"admin@comite.test\",\"password\":\"$PASS\"}" http://localhost:3000/api/v1/auth/sign-in
curl -i -b jar.txt http://localhost:3000/api/v1/me
curl -i -b jar.txt -c jar.txt -X POST -H "Origin: http://localhost:3000" http://localhost:3000/api/v1/auth/sign-out
curl -i -b jar.txt http://localhost:3000/api/v1/me
rm -f jar.txt
```

Résultats attendus : 200, 200, 204, 401.

## 9. Limites connues

- **Limitation des tentatives en mémoire :** perdue au redémarrage et non partagée entre instances. Elle suffit pour une instance unique ; une exploitation multi-instance demandera un stockage partagé.
- **Verrouillage de compte :** un attaquant peut bloquer temporairement un compte connu en multipliant les échecs. Compromis à valider avec l'équipe.
- **Pas de renouvellement glissant :** la session expire 12 h après la connexion.
- **Pas de changement de mot de passe ni de réinitialisation** dans ce module : ils relèvent de la gestion des comptes.
- **Séparation des rôles PostgreSQL** (migration et exécution) à qualifier avant déploiement, comme indiqué dans `TESTS_BDD.md`.
- **Frontend non branché :** `static-auth.ts` et le cookie de démonstration restent en place jusqu'à l'intégration.
