# Gestion des membres, mandats et sièges (Module `committee`)

Ce document décrit l'implémentation backend du module `committee` : annuaire des membres du comité scientifique, cycle de vie des mandats, gestion des sièges et des suppléances. Il complète [`ARCHITECTURE_BACKEND.md`](ARCHITECTURE_BACKEND.md), [`ROLES_ET_PERMISSIONS.md`](ROLES_ET_PERMISSIONS.md) et [`database/REGLES_INTEGRITE.md`](database/REGLES_INTEGRITE.md).

## 1. Vue d'ensemble et architecture

L'implémentation respecte la séparation stricte des responsabilités :
`Route API (Next.js) → DTO (Zod) → Service (Règles métier & Transactions) → Repository (Prisma) → PostgreSQL`.

| Fichier                                             | Rôle                                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `src/app/api/v1/members/route.ts`                   | `GET` liste paginée/filtrée, `POST` création atomique membre + mandat                  |
| `src/app/api/v1/members/[id]/route.ts`              | `GET` détail d'un membre, `PATCH` édition d'annuaire, `DELETE` retrait autorisé        |
| `src/app/api/v1/members/[id]/mandates/route.ts`     | `GET` historique des mandats, `POST` ajout / renouvellement                            |
| `src/app/api/v1/mandates/[id]/route.ts`             | `PATCH` modification encadrée d'un mandat                                              |
| `src/app/api/v1/seats/route.ts`                     | `GET` liste des sièges et occupation (`?asOf=YYYY-MM-DD`), `POST` création             |
| `src/app/api/v1/seats/[id]/route.ts`                | `PATCH` modification du libellé d'un siège                                             |
| `backend/modules/committee/committee.dto.ts`        | Schémas Zod d'entrée, validation des dates civiles et types de sortie                  |
| `backend/modules/committee/committee.service.ts`    | Logique métier, contrôle RBAC, gestion des erreurs et transactions                     |
| `backend/modules/committee/committee.repository.ts` | Requêtes Prisma isolées sur `Member`, `Mandate` et `Seat`                              |
| `backend/workflows/mandate-changes.ts`              | Revalidation des participations futures et helpers réutilisables (Réunions / Scrutins) |
| `backend/tests/committee.test.ts`                   | Suite de tests automatisés sur base PostgreSQL dédiée                                  |

## 2. Règles métier et garanties d'intégrité

- **Création atomique (`MET-03`) :** `POST /api/v1/members` insère le membre et son premier mandat dans une transaction unique (`runInCommitteeTransaction`). En cas d'échec (chevauchement de siège, fonction unique déjà occupée, siège inexistant), la transaction est annulée intégralement.
- **Indépendance compte / membre (`MET-01`) :** La création d'un membre dans l'annuaire ne crée pas de compte utilisateur (`account: null`). La fonction exercée dans un mandat (`PRESIDENT`, `SECRETARY`, `MEMBER`, `ARCHIVIST`, `ADMIN`) reste distincte du rôle d'accès du compte.
- **Périodes inclusives et non-chevauchement :** Les dates sont traitées comme des jours civils (`YYYY-MM-DD`, bornes inclusives `[startDate, endDate]`). Les contraintes PostgreSQL `EXCLUDE USING gist` interdisent :
  - deux titulaires (`TITULAR`) ou deux suppléants (`SUBSTITUTE`) simultanés sur un même siège ;
  - le cumul simultané de plusieurs mandats pour un même membre ;
  - le cumul simultané des fonctions uniques (`PRESIDENT`, `SECRETARY`, `ARCHIVIST`).
- **Renouvellement et historique (`MET-03` / `MET-04`) :** L'ajout d'un mandat crée une nouvelle ligne sans altérer les mandats précédents. Tout mandat référencé par un vote (`ballot_votes`) ou une séance démarrée/clôturée (`IN_PROGRESS`, `CLOSED`, `MINUTES_SIGNED`) devient immuable (`409 CONFLICT`).
- **Coordination avec les réunions planifiées (`MET-04` / `MET-05`) :** Lorsqu'un mandat non historique voit ses dates modifiées, `handleMandateDatesChanged` vérifie les participations aux réunions `PLANNED` et retire automatiquement celles dont la date n'est plus couverte par le mandat.
- **Suppression contrôlée (`MET-04`) :** `DELETE /api/v1/members/{id}` est refusé (`409 CONFLICT`) dès lors que le membre est rattaché à un compte utilisateur, une participation à une réunion, une action de suivi ou une proposition d'ordre du jour.

## 3. Contrat des endpoints REST

Toutes les routes exigent une session valide (`comite_session`). Les mutations (`POST`, `PATCH`, `DELETE`) exigent en outre la capacité `accounts.administer` (rôle `ADMIN`) et un en-tête `Origin` conforme à `APP_ORIGIN`.

| Méthode  | Endpoint                        | Accès       | Statuts                                  | Description                                                                                               |
| -------- | ------------------------------- | ----------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/members`               | Authentifié | `200`, `400`, `401`                      | Liste paginée (`page`, `pageSize`) avec filtres (`q`, `function`, `kind`, `seatId`, `status`)             |
| `POST`   | `/api/v1/members`               | `ADMIN`     | `201`, `400`, `401`, `403`, `409`        | Création atomique d'un membre et de son premier mandat                                                    |
| `GET`    | `/api/v1/members/{id}`          | Authentifié | `200`, `401`, `404`                      | Détail d'un membre, historique complet des mandats et compte lié éventuel                                 |
| `PATCH`  | `/api/v1/members/{id}`          | `ADMIN`     | `200`, `400`, `401`, `403`, `404`, `409` | Mise à jour des coordonnées d'annuaire (`fullName`, `email`, `phone`, `notes`)                            |
| `DELETE` | `/api/v1/members/{id}`          | `ADMIN`     | `204`, `401`, `403`, `404`, `409`        | Suppression physique d'un membre non référencé                                                            |
| `GET`    | `/api/v1/members/{id}/mandates` | Authentifié | `200`, `401`, `404`                      | Liste chronologique des mandats du membre                                                                 |
| `POST`   | `/api/v1/members/{id}/mandates` | `ADMIN`     | `201`, `400`, `401`, `403`, `404`, `409` | Ajout ou renouvellement d'un mandat                                                                       |
| `PATCH`  | `/api/v1/mandates/{id}`         | `ADMIN`     | `200`, `400`, `401`, `403`, `404`, `409` | Modification encadrée d'un mandat non historique                                                          |
| `GET`    | `/api/v1/seats`                 | Authentifié | `200`, `400`, `401`                      | Liste des sièges et de leurs occupants (`titular`, `substitute`) à la date courante ou `?asOf=YYYY-MM-DD` |
| `POST`   | `/api/v1/seats`                 | `ADMIN`     | `201`, `400`, `401`, `403`, `409`        | Création d'un siège                                                                                       |
| `PATCH`  | `/api/v1/seats/{id}`            | `ADMIN`     | `200`, `400`, `401`, `403`, `404`, `409` | Modification du libellé d'un siège                                                                        |

## 4. Fonctions réutilisables pour les modules Réunions et Scrutins

Le fichier `backend/workflows/mandate-changes.ts` expose deux helpers pour les futurs modules :

- `getApplicableMandateForDate(db, memberId, civilDate)` : retourne le mandat actif d'un membre à une date civile donnée (bornes inclusives) ou `null`.
- `getActiveSeatsOnDate(db, civilDate)` : retourne la liste des sièges occupés (par un titulaire et/ou un suppléant) à une date civile donnée, permettant le calcul du quorum et de la représentation en scrutin (`MET-13`).

## 5. Procédures de test

### Tests automatisés

```bash
pnpm test:backend
```
