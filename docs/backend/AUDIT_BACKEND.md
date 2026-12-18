# Backend du Journal d’audit · Sprint 03

Le journal expose les événements persistés dans PostgreSQL aux administrateurs actifs. Il couvre les mutations métier sensibles déjà livrées, y compris la création, la mise à jour et le retrait dans le Comité. Il utilise le modèle `AuditEvent` existant et les protections SQL append-only.

## Architecture

| Fichier                                     | Responsabilité                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `backend/modules/audit/audit.dto.ts`        | Validation des filtres et DTO.                                                                   |
| `backend/modules/audit/audit.catalog.ts`    | Catalogue des opérations et validation du contexte autorisé pour chaque couple opération/type.   |
| `backend/modules/audit/audit.repository.ts` | Lecture paginée et insertion interne avec Prisma.                                                |
| `backend/modules/audit/audit.service.ts`    | Autorisation de lecture, projection du DTO et point d’entrée transactionnel `record(tx, event)`. |
| `src/app/api/v1/audit-events/route.ts`      | Handler GET protégé et validation des paramètres de requête.                                     |

## Contrat HTTP

`GET /api/v1/audit-events` renvoie `200` et l’enveloppe `{ data: AuditEventDto[], page: { number, size, total } }`. Les filtres sont facultatifs et se combinent par intersection.

| Paramètre        | Format et application                                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `from`           | Borne incluse, instant ISO 8601 avec secondes et fuseau `Z` ou `±HH:MM`. Fraction facultative de 1 à 3 chiffres.                                   |
| `to`             | Borne exclue, même format. Lorsque les deux bornes sont renseignées, `from` doit précéder `to`.                                                    |
| `actorAccountId` | UUID du compte, actif ou désactivé.                                                                                                                |
| `entityType`     | Code ASCII de 1 à 64 caractères. Première lettre, puis lettres, chiffres ou `_`. Comparaison sans distinction de casse pour les types historiques. |
| `operation`      | Code ASCII de 1 à 64 caractères. Première lettre majuscule, puis majuscules, chiffres ou `_`. Comparaison exacte.                                  |
| `page`           | Entier de 1 à `Number.MAX_SAFE_INTEGER`, défaut 1.                                                                                                 |
| `pageSize`       | Entier de 1 à 100, défaut 25.                                                                                                                      |

Les paramètres inconnus ou répétés renvoient `400`. Dans une URL, encoder le signe `+` d’un décalage en `%2B`. Les événements sont triés par `occurredAt DESC, id DESC`. Le total et les lignes d’une page sont lus dans le même instantané PostgreSQL, après tous les filtres. Une page hors plage est vide et conserve le total filtré. Les insertions entre deux requêtes peuvent déplacer les lignes entre les pages.

```http
GET /api/v1/audit-events?entityType=MEETING&operation=MEETING_INVITATIONS_SENT&page=1&pageSize=25
Cookie: <cookie de session>
```

```json
{
  "data": [
    {
      "id": "64dd2d3f-f6dd-4a37-bada-f36c079b1ebd",
      "occurredAt": "2026-12-18T11:03:20.000Z",
      "actorAccountId": "6b838aa3-d004-4e0b-9cca-9ae7a19bea94",
      "actor": {
        "currentName": "Camille Martin",
        "currentRole": "SECRETARY",
        "isActive": true
      },
      "operation": "MEETING_INVITATIONS_SENT",
      "entityType": "MEETING",
      "entityId": "b2d09cf4-38a3-4fa4-90aa-64642eff071e",
      "details": { "recipientCount": 6, "isResend": false }
    }
  ],
  "page": { "number": 1, "size": 25, "total": 1 }
}
```

`id` et `entityId` sont des UUID. `occurredAt` est un instant ISO 8601 UTC. `operation` et `entityType` reprennent les codes persistés, y compris la casse historique. `actorAccountId` et `actor` sont `null` pour un événement système ou un auteur inconnu. Le bloc `actor` décrit le compte actuel, même désactivé. Son nom, son rôle et son état peuvent évoluer après l’événement. `details` est un objet JSON ou `null` lorsque le catalogue ne permet de restituer aucun champ. Un journal vide renvoie `{"data":[],"page":{"number":1,"size":25,"total":0}}`.

| HTTP | Code               | Cas                                                                  |
| ---- | ------------------ | -------------------------------------------------------------------- |
| 400  | `VALIDATION_ERROR` | Paramètre inconnu, en double, invalide ou bornes mal ordonnées.      |
| 401  | `UNAUTHENTICATED`  | Session absente, invalide ou expirée, compte désactivé.              |
| 403  | `FORBIDDEN`        | Compte authentifié sans le rôle `ADMIN` et la capacité `audit.read`. |

Les réponses utilisent `Cache-Control: private, no-store` et l’enveloppe d’erreur commune. L’API expose uniquement GET.

`GET /api/v1/audit-events/filters` fournit les options des sélecteurs depuis le journal. La réponse contient `{ data: { actors, operations, entityTypes } }`. Chaque acteur expose uniquement `id`, `currentName` et `isActive`. Les comptes désactivés restent présents s’ils ont des traces. Les codes d’opération valides conservent leur casse exacte. Les types valides sont ramenés en majuscules et dédupliqués pour correspondre au filtre du journal. La route n’accepte aucun paramètre et applique les mêmes contrôles d’accès et de cache que la liste.

## Catalogue et couverture

Les types ci-dessous sont écrits comme ils sont stockés par les producteurs. Les opérations historiques restent accessibles avec leur code d’origine. Les champs facultatifs absents ou invalides sont omis.

| Module et type                              | Opérations                                                                                                          | Contexte autorisé                                                                                                                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Comptes · `account`                         | `CREATE_ACCOUNT`, `UPDATE_ACCOUNT`, `DEACTIVATE_ACCOUNT`, `REACTIVATE_ACCOUNT`                                      | Noms de champs d’identité ou `isActive`, état actif sur création et bascule. Un changement de rôle est tracé via le nom du champ `role`.                                                     |
| Comité · `MEMBER`                           | `MEMBER_CREATED`, `MEMBER_UPDATED`, `MEMBER_DELETED`                                                                | Pour la modification, noms des champs `fullName`, `email`, `phone`, `notes`.                                                                                                                 |
| Comité · `MANDATE`                          | `MANDATE_CREATED`, `MANDATE_UPDATED`, `MANDATE_DELETED`                                                             | `memberId`, `seatId`. Pour la modification, noms de champs `seatId`, `function`, `kind`, `startDate`, `endDate`. Cela inclut le mandat initial et ceux supprimés lors du retrait du membre.  |
| Comité · `SEAT`                             | `SEAT_CREATED`, `SEAT_UPDATED`                                                                                      | Pour la modification, nom du champ `label`.                                                                                                                                                  |
| Réunions · `MEETING`                        | `MEETING_PLANNED`, `MEETING_UPDATED`, `MEETING_PARTICIPANTS_REPLACED`                                               | `participantsCount`, noms des champs modifiés sur `MEETING_UPDATED`.                                                                                                                         |
| Réunions · `MEETING`                        | `MEETING_INVITATIONS_SENT`, `MEETING_ATTENDANCE_UPDATED`, `MEETING_CANCELLED`, `MEETING_STARTED`, `MEETING_CLOSED`  | Respectivement `recipientCount` et `isResend`, `updatedCount` et `invalidatedVotesCount`, `notifiedRecipientsCount`, `startedAt`, `closedAt`.                                                |
| Agenda · `AGENDA`                           | `AGENDA_PROPOSAL_CREATED`, `AGENDA_PROPOSAL_UPDATED`, `AGENDA_PROPOSAL_DELETED`, `AGENDA_ATTACHMENT_ADDED`          | `meetingId`, noms des champs modifiés pour l’édition et `fileId` pour la pièce ajoutée.                                                                                                      |
| Agenda · `AGENDA`                           | `AGENDA_PROPOSAL_APPROVED`, `AGENDA_PROPOSAL_REJECTED`, `AGENDA_REORDERED`                                          | `meetingId`, verdict de revue, rang pour l’approbation ou nombre de points pour le réordonnancement. Pour le réordonnancement, `entityId` identifie la réunion.                              |
| Décisions · `DECISION`                      | `DECISION_CREATED`                                                                                                  | `meetingId` et éventuellement `agendaProposalId`.                                                                                                                                            |
| Scrutins · `BALLOT`                         | `BALLOT_OPENED`, `BALLOT_THRESHOLDS_UPDATED`, `BALLOT_VOTE_RECORDED`, `BALLOT_VOTE_RETRACTED`, `BALLOT_CLOSED`      | À l’ouverture, `decisionId` et `meetingId`. Pour les seuils, noms des champs modifiés. Les votes et retraits enregistrent l’action seule. À la clôture, `decisionId`.                        |
| Actions · `action`                          | `ACTION_CREATED`, `ACTION_UPDATED`, `ACTION_REASSIGNED`                                                             | IDs de responsable et de décision, échéances, champs modifiés et statut initial selon l’opération.                                                                                           |
| Actions · `action`                          | `ACTION_MOVED`, `ACTION_STATUS_CHANGED`, `ACTION_DELETED`                                                           | Statut et rang, valeurs précédentes pour les changements.                                                                                                                                    |
| Documents · `document`                      | `DOCUMENT_CREATED`, `DOCUMENT_UPDATED`, `DOCUMENT_VERSION_ADDED`, `DOCUMENT_APPROVED`                               | Visibilité et ID de réunion pour la création et l’édition, noms des champs modifiés pour l’édition. La version conserve `versionId`, `number` et `fileId`. La validation conserve le statut. |
| Imports historiques · `decision`, `minutes` | `IMPORT_HISTORICAL_DECISION`, `IMPORT_HISTORICAL_MINUTES`                                                           | Provenance `source: "frontend_fixture"` et actor nullable. Le seed fournit les événements existants.                                                                                         |
| PV · `MINUTES`                              | `MINUTES_CREATED`, `MINUTES_UPDATED`, `MINUTES_SUBMITTED`, `MINUTES_RETURNED`, `MINUTES_SIGNED`, `MINUTES_ARCHIVED` | Contrat pour le futur producteur. Statut et version.                                                                                                                                         |
| Archives · `DECISION`, `DOCUMENT`           | `DECISION_ARCHIVED`, `DOCUMENT_ARCHIVED`                                                                            | Contrat pour les futurs producteurs. Identification de l’objet et de l’acteur.                                                                                                               |

L’édition du profil, les opérations personnelles de notification, les rappels et les lectures de fichiers suivent leurs contrats existants. L’ajout de pièces et de versions est tracé par Agenda et Documents. L’import applicatif reste à raccorder si une commande dédiée est livrée.

## Transactions, confidentialité et immutabilité

Toutes les mutations journalisées appellent `record(tx, event)` sous le verrou transactionnel du comité. PostgreSQL fournit l’instant de persistance. Un rollback retire ensemble les effets métier et l’événement, y compris avant un retry transactionnel. Les services comparent l’état avant et après pour distinguer une commande répétée sans effet d’une modification réelle. Un renvoi volontaire de convocation constitue un nouvel événement.

Le catalogue filtre les clés et vérifie les types et valeurs des champs autorisés à l’écriture et à la lecture. Les titres, contenus libres, motifs de rejet et lieux de réunion sont exclus. Les choix individuels de vote, les secrets, les empreintes de mots de passe et les clés de stockage sont exclus. Pour un code non catalogué ou un couple incohérent, le contexte renvoyé vaut `null`. Les lignes historiques restent intactes. Les UUID de cibles servent aux références historiques. Les API métier appliquent leurs autorisations propres à l’ouverture d’un objet, et les protections PostgreSQL existantes refusent `UPDATE`, `DELETE` et `TRUNCATE` du journal.

## Raccordement FR, EN et AR

L’interface traduit les codes connus d’opération et de type et affiche les codes historiques inconnus. Elle utilise le nom actuel du compte et un libellé localisé pour l’acteur système ou inconnu. Les bornes correspondent aux jours civils d’Alger. Le lendemain du dernier jour inclus fournit la borne `to` exclusive. La recherche libre parcourt la projection autorisée du périmètre structuré et compare les textes affichés, les codes et l’UUID de l’objet.

## Recette Postman

1. Sur un environnement de recette, envoyer `POST /api/v1/auth/sign-in` avec les identifiants de l’administrateur, `Content-Type: application/json` et `Origin` égal à `APP_ORIGIN`. Conserver le cookie de session dans Postman.
2. Envoyer `GET /api/v1/audit-events?page=1&pageSize=25`. Vérifier le statut, l’en-tête de cache et l’enveloppe de pagination.
3. Créer un siège via `POST /api/v1/seats` avec `{"label":"Siège de recette"}` et l’origine autorisée. Filtrer le journal avec `?entityType=SEAT&operation=SEAT_CREATED`. Vérifier l’UUID du siège et celui de l’acteur.
4. Modifier le libellé puis rejouer le même PATCH. Le filtre `?operation=SEAT_UPDATED` présente une seule trace pour cette modification effective. Combiner ensuite `from`, `to` et `actorAccountId`.
5. Rejouer une lecture sans cookie puis avec la session d’un membre. Vérifier `401`, puis `403`. Une requête `POST /api/v1/audit-events` reçoit `405`.

## Vérification automatisée

`backend/tests/audit.test.ts` couvre l’accès des cinq rôles, la validation, la pagination, les événements historiques, la confidentialité, le Comité, les répétitions sans effet, le rollback et le retry. Les suites historiques vérifient aussi les producteurs et les protections SQL. Les tests utilisent les bases PostgreSQL isolées décrites dans [Tests automatisés PostgreSQL](../database/TESTS_BDD.md).

Le test de non-régression de `DELETE /api/v1/ballots/{id}/my-vote` vérifie la réponse `204` sans corps, la suppression du vote en base et l’absence de trace d’audit supplémentaire lors d’un second retrait.

| Commande            | Résultat                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------- |
| `pnpm build`        | Build de production réussi, route `/api/v1/audit-events` incluse.                           |
| `pnpm check`        | ESLint, TypeScript avec les types Next.js régénérés, Prettier et validation Prisma réussis. |
| `pnpm test:backend` | 160 réussis, dont 10 scénarios Audit, 0 échec et 0 ignoré.                                  |
| `pnpm db:test`      | 27 réussis, 0 échec et 0 ignoré.                                                            |
