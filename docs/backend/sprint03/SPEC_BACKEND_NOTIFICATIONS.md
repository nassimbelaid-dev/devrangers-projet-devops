# Sprint 03 · Backend des notifications

**Responsable proposé** — Personne 1, avec le Journal d’audit. Livrer le centre, la cloche et les rappels serveur. Partager la synthèse avec la personne responsable du Tableau de bord et raccorder les émetteurs des lots précédents.

## Règles métier et accès

- Chaque compte actif (`notifications.self`) lit et modifie uniquement ses propres notifications. La boîte courante et la cloche excluent les archivées et les retirées. Les archives personnelles excluent les retirées. Le compteur non lu couvre toute la boîte courante, indépendamment de la taille de l’extrait récent.
- `readAt` et `archivedAt` enregistrent les transitions de lecture et d’archivage. Revenir à non lu ou restaurer efface la date concernée. `deletedAt` représente un retrait terminal. L’historique conserve la clé de déduplication, même après retrait.
- Les avis sont internes. L’émetteur peut être absent pour un événement système. Vérifier le couple type et UUID de la cible à l’émission et ses droits lors de l’ouverture. La notification reste personnelle et les projections limitent les détails sensibles, notamment après la perte de l’accès métier.

## Routes et données

| Méthode et route                           | Entrée                                                                          | Résultat                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `GET /api/v1/notifications`                | Filtres proposés `view=inbox\|archived`, `read`, `category`, `page`, `pageSize` | `200`, liste personnelle paginée, plus récentes d’abord.                     |
| `GET /api/v1/notifications/{id}`           | UUID de la notification personnelle                                             | `200`, détail.                                                               |
| `GET /api/v1/notifications/summary`        | Session courante                                                                | `200`, `{ "data": { "unreadCount": 0, "recent": [] } }` pour une boîte vide. |
| `PATCH /api/v1/notifications/{id}`         | Au moins un booléen parmi `read` et `archived`                                  | `200`, état appliqué, par exemple `{"read":true}` renseigne `readAt`.        |
| `POST /api/v1/notifications/mark-all-read` | Sans corps, boîte courante du compte                                            | `200`, synthèse actualisée proposée.                                         |
| `DELETE /api/v1/notifications/{id}`        | Sans corps                                                                      | `204`, retrait logique.                                                      |

- Le DTO proposé expose `id`, `kind`, `category`, `priority`, `title`, `preview`, `senderName`, `createdAt`, `readAt`, `archivedAt` et une `target` typée nullable. Le détail ajoute `detail` et `context`. Les champs optionnels `titleKey`, `messageKey`, `templateValues` servent aux libellés FR/EN/AR. Le frontend construit la navigation locale à partir de la cible et utilise le texte persisté en repli. Garder `dedupeKey` interne.
- Utiliser les codes stables des enums, les dates ISO UTC et l’enveloppe commune. Paginer par `createdAt` décroissant puis UUID (`pageSize` par défaut 25, max 100), après filtre destinataire, retrait, vue et filtres de recherche. Vérifier le format paginé au niveau HTTP. Confirmer la limite de `recent` avec la cloche et le tableau de bord. Utiliser `400` pour entrées invalides, `401` pour la session, `403` pour l’origine refusée et `404` pour une notification absente, retirée ou d’un autre compte.

## Émission et rappels

| Événement                                                     | Destinataires actifs et type                                                                                                                                                                                       |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Convocation ou renvoi, modification significative, annulation | Participants invités (`CONVOCATION`), union des anciens et nouveaux après convocation (`REUNION_MODIFIEE`), ou comptes effectivement convoqués (`REUNION_ANNULEE`).                                                |
| Proposition / revue d’agenda                                  | Présidents (`PROPOSITION_AGENDA`), puis auteur (`REVUE_AGENDA`).                                                                                                                                                   |
| Décision adoptée ou rejetée                                   | Participants de la réunion (`AVIS_DECISION`), une occurrence par résultat.                                                                                                                                         |
| Attribution, réattribution, échéance modifiée                 | Responsable (`ACTION_ATTRIBUEE`, `ACTION_ECHEANCE_MODIFIEE`), ancien et nouveau en cas de réattribution (`ACTION_REATTRIBUEE`), selon MET-26 et les conditions du module Actions.                                  |
| PV soumis, retourné, signé                                    | Présidents (`PV_SIGNATURE`), secrétaires (`PV_CORRECTION`, puis `PV_SIGNE`), avis distinct aux archivistes à la signature (`PV_ARCHIVES`).                                                                         |
| Rappels planifiés                                             | Participants d’une réunion `PLANNED` à venir dans 24 h (`RAPPEL_REUNION`), responsable d’une action hors `DONE` dans les 48 h avant la fin de son échéance locale (`RAPPEL_ACTION`) ou après (`ACTION_EN_RETARD`). |

- Créer `backend/modules/notifications/` et partager un service `emit(tx, ...)` avec les producteurs. Réutiliser `Notification`, les enums Prisma et l’unicité `(recipientAccountId, dedupeKey)`. Émettre dans la transaction de la mutation, avec une clé stable pour le couple occurrence/destinataire, y compris après retry ou retrait. Une nouvelle modification effective ou un renvoi volontaire produit une nouvelle occurrence. L’annulation continue à rechercher les convocations persistées, y compris retirées, conformément à la fiche Réunions. La convocation explicite exige un destinataire actif.
- Ajouter les rappels à `backend/jobs/maintenance.ts` via `pnpm jobs:maintenance`, en conservant la purge des sessions. Partager une horloge injectable. Convertir les dates/heures de séance et la fin du jour civil d’échéance dans `Africa/Algiers`. Utiliser des clés par type et occurrence de date/heure ou d’échéance et distinguer rappel et retard. Revalider éligibilité, statut et destinataire sous `runInCommitteeTransaction`, y compris si l’action vient d’être réaffectée, terminée ou la réunion annulée. La cadence proposée est une minute, à confirmer avec DevOps.
- Protéger les routes par session et `notifications.self`, avec `APP_ORIGIN` sur les écritures et validation Zod stricte. Rendre les transitions déjà appliquées idempotentes en conservant leurs horodatages. Mutualiser le service de synthèse entre la cloche et le tableau de bord.

## Recette à livrer

- Vérifier l’isolation de deux comptes sur liste, détail et mutations, y compris l’admin. Tester lecture, non lu, archive, restauration, lecture groupée et retrait. Vérifier les compteurs et une cible devenue inaccessible.
- Tester chaque ciblage avec des comptes actifs et inactifs, le retry et le renvoi volontaire. Rejouer une occurrence après retrait et vérifier la conservation de la ligne initiale. Tester les limites 24 h et 48 h, le retard après la fin du jour à Alger et les courses du job avec annulation ou achèvement.
- Exécuter `pnpm test:backend` sur la base isolée et transmettre DTO, droits, exemples et codes confirmés. [Base de test](../../database/TESTS_BDD.md)

[Réunions et convocations](../SPEC_BACKEND_REUNIONS.md) · [Ordre du jour](../SPEC_BACKEND_ORDRE_DU_JOUR.md) · [Tableau de bord](SPEC_BACKEND_TABLEAU_DE_BORD.md) · [MET-26 à MET-29](../../database/REGLES_INTEGRITE.md#46-notifications-et-audit) · [Tâche de maintenance](../../../backend/jobs/maintenance.ts)
