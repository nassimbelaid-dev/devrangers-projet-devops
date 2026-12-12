# Sprint 02 · Backend des scrutins et des résultats

**Responsable proposé** — Personne 1, avec le module Décisions. Livrer l’écran **Votes**, le bulletin personnel et le résultat définitif. Coordonner la mise à jour des présences et la garde de clôture avec la personne responsable de Réunions.

## Règles métier et accès

- Le président (`decisions.manage`) ouvre un scrutin `OPEN` pour une décision `PENDING` d’une réunion `IN_PROGRESS` et le clôture pendant la séance. Un seul scrutin par décision, y compris après un résultat sans quorum. Les seuils acceptent 1 à 100 inclus avec au plus deux décimales. Les valeurs Prisma par défaut sont 60 % pour le quorum et 50 % pour la majorité. Confirmer les conditions précises de modification pendant l’ouverture.
- Un siège est actif si au moins un mandat couvre le jour de séance, bornes inclusives, même si aucun de ses membres n’est invité. Le titulaire actif présent représente le siège en priorité. Sinon, le suppléant actif présent le représente, y compris si le titulaire est vacant. Une présence `null` est inéligible.
- `PRESIDENT`, `SECRETARY` et `MEMBER` votent (`ballots.vote`) uniquement sous leur identité de membre lié, avec participation et mandat valides et représentation effective. Le service déduit la réunion, la participation, le mandat et le siège. Dépôt, modification et retrait concernent le vote propre, en séance et pendant `OPEN`. Un changement d’éligibilité retire les votes devenus incompatibles dans **tous** les scrutins ouverts de la réunion, dans la transaction de présence ou de mandat concernée. Aucun ancien choix n’est restauré.
- Appliquer aux lectures le périmètre Décisions/Réunions. Renvoyer uniquement le vote propre et les agrégats autorisés. Les identités des représentants peuvent être projetées selon les droits, sans association aux choix. Exclure les votes nominatifs d’autrui des DTO, exports, captures et audits, y compris pour `ADMIN`. Confirmer l’accès aux agrégats provisoires avant de les exposer.

## Routes et données

| Méthode et route                        | Entrée                                                              | Résultat                                                       |
| --------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------- |
| `GET /api/v1/ballots`                   | Filtres proposés `meetingId`, `state`, `page`, `pageSize`           | `200`, scrutins accessibles et pagination.                     |
| `GET /api/v1/ballots/{id}`              | UUID du scrutin                                                     | `200`, détail et résultat persistant si clos.                  |
| `POST /api/v1/decisions/{id}/ballot`    | `quorumPercent` et `majorityPercent` facultatifs, chaînes décimales | `201`, scrutin ouvert.                                         |
| `PATCH /api/v1/ballots/{id}/thresholds` | Au moins un des deux seuils, selon le contrat confirmé              | `200`, seuils appliqués.                                       |
| `PUT /api/v1/ballots/{id}/my-vote`      | `{"choice":"FOR"}` ou `AGAINST`, `ABSTAIN`                          | `200`, vote propre avec `choice` et `votedAt`.                 |
| `DELETE /api/v1/ballots/{id}/my-vote`   | Sans corps                                                          | `204`, retrait du vote propre.                                 |
| `POST /api/v1/ballots/{id}/close`       | Sans corps                                                          | `200`, détail avec résultat définitif et issue de la décision. |

- Le DTO de détail proposé contient `id`, `meetingId`, `decisionId`, `state`, les seuils en chaînes décimales, `openedAt`, `closedAt`, `myVote` nullable, la représentation autorisée et `result` nullable. Pour le résultat, projeter seuils figés, compteurs et issue (`ADOPTED`, `REJECTED`, `QUORUM_NOT_REACHED`). Utiliser les captures historiques plutôt que la feuille courante pour les scrutins clos. Préserver les dates historiques inconnues à `null`.
- Utiliser `{ "data": ... }` et la pagination commune (`page >= 1`, taille par défaut 25, max 100, ordre stable avec UUID). Confirmer la sérialisation sur HTTP avec `protectedHandler`. Rejeter champs inconnus, provenance fournie et seuils invalides avec `400`. Prévoir `401` pour la session, `403` pour rôle, origine ou inéligibilité sur un scrutin visible, `404` hors périmètre et `409` pour état incompatible, notamment `BALLOT_ALREADY_CLOSED` et `BALLOT_ALREADY_EXISTS` (codes à confirmer pour le frontend).

## Calcul et implémentation backend

| Valeur                | Règle                                                                                                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Quorum minimal        | `ceil(activeSeatCount * quorumPercent / 100)`. Atteint si au moins un siège est actif et si les représentés atteignent le minimum.                                                                                                   |
| Participation         | Pourcentage arrondi des sièges représentés parmi les actifs, ou zéro sans siège actif.                                                                                                                                               |
| Déposés / non déposés | Pour + contre + abstention. Les non déposés sont les sièges représentés moins les votes déposés.                                                                                                                                     |
| Exprimés / majorité   | Pour + contre. Avec quorum, adoption si `expressedCount > 0` et `forCount * 100 > majorityPercent * expressedCount`. Une égalité ou zéro exprimé donne `REJECTED`. Calculer avec des décimaux exacts ou des entiers mis à l’échelle. |

- Réutiliser `Ballot`, `BallotVote`, `BallotResult`, `MeetingParticipant` et les mandats. Partager les DTO, services et repositories dans `backend/modules/deliberations/` et la logique d’invalidation avec le workflow de présence. Utiliser le handler commun, Zod strict et `runInCommitteeTransaction` avec revalidation de l’acteur. Verrouiller la réunion puis les scrutins par UUID sous le verrou commun avant de lire les données décisives. Les FK composites et les unicités par scrutin/siège et scrutin/participation protègent la provenance.
- À la clôture, recalculer la représentation et les votes valides, insérer exactement un `BallotResult` **pendant `OPEN`**, avec `ruleVersion`, `snapshotVersion`, captures de présence et de représentation, puis passer à `CLOSED`. Appliquer l’issue à la décision, ajouter l’audit et émettre `AVIS_DECISION` aux comptes actifs des participants lorsque la décision est définitive. Utiliser une occurrence par résultat et destinataire. Valider le tout au même commit, contraintes différées comprises.
- Sans quorum, conserver l’issue `QUORUM_NOT_REACHED` sur le résultat et la décision en `PENDING`. Les scrutins clos, leurs votes, paramètres et résultats restent immuables. La clôture de la réunion vérifie l’absence de scrutin `OPEN` sous le même verrou.

## Recette à livrer

- Couvrir titulaire et suppléant présents ensemble, titulaire absent ou vacant, présence inconnue et siège actif non invité. Vérifier l’invalidation sur tous les scrutins ouverts et l’absence de restauration des votes.
- Couvrir seuils décimaux, égalité à la majorité, abstentions, zéro siège actif, aucun vote exprimé, absence de quorum et refus d’un deuxième scrutin. Vérifier le résultat historique du seed et la confidentialité pour chaque rôle.
- Tester la concurrence présence/vote et dépôt/clôture, le commit atomique du résultat et le refus de clôture de réunion avec scrutin ouvert. Exécuter `pnpm test:backend` et livrer les DTO, exemples et codes confirmés. [Base de test](../../database/TESTS_BDD.md)

[Réunions](../SPEC_BACKEND_REUNIONS.md) · [Décisions](SPEC_BACKEND_DECISIONS.md) · [Annuaire et mandats](../COMMITTEE_BACKEND.md) · [Protections SQL](../../database/PROTECTIONS_SQL.md) · [MET-10 à MET-17](../../database/REGLES_INTEGRITE.md)
