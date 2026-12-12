# Sprint 02 · Backend des décisions

**Responsable proposé** — Personne 1, avec le module Scrutins. Livrer la création depuis **Réunions**, les lectures de l’écran **Décisions** et le contrat de décision adoptée à partager dès le début du sprint avec le module Actions.

## Règles métier et accès

- Le président seul (`decisions.manage`) crée une décision `PENDING` pendant une réunion `IN_PROGRESS`. La réunion est obligatoire et le point d’agenda facultatif doit appartenir à cette réunion. L’exigence éventuelle d’un point `APPROVED` reste à confirmer. L’ordre officiel continue à contenir uniquement les points `APPROVED`.
- La référence métier est unique. Conserver celles du seed. Le format et le mode d’attribution restent à confirmer. L’architecture propose une génération serveur atomique avec gestion des collisions, à partir d’un préfixe, de l’année et d’un suffixe. Proposer le jour de séance comme `decisionDate` pour la création interactive et confirmer ce contrat avec le frontend.
- Seul le service de clôture applique `ADOPTED` ou `REJECTED` et `finalSource: BALLOT` lorsqu’il y a quorum. Un scrutin clos sans quorum laisse `PENDING` et `finalSource: null`. Le blocage du vote est dérivé du résultat `QUORUM_NOT_REACHED`. Préserver `HISTORICAL_IMPORT` et les références historiques sans scrutin.
- Partager la politique de lecture avec Réunions et Scrutins. Comme base proposée, appliquer le périmètre de la réunion à la liste, au détail et aux décisions proposées dans le formulaire Actions. Confirmer les lectures hors invitation avant d’étendre ce périmètre. Les accès d’archivage sont traités au Sprint 03.

## Routes et données

| Méthode et route                       | Entrée                                                                               | Résultat                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `GET /api/v1/decisions`                | Filtres proposés `meetingId`, `status`, `q` (référence ou titre), `page`, `pageSize` | `200`, liste et total des décisions accessibles. |
| `GET /api/v1/decisions/{id}`           | UUID de la décision                                                                  | `200`, détail autorisé.                          |
| `POST /api/v1/meetings/{id}/decisions` | `title` obligatoire, `description` et `agendaProposalId` facultatifs                 | `201`, décision en attente.                      |

- Le DTO proposé contient `id`, `reference`, `meetingId`, `agendaProposalId`, `title`, `description`, `decisionDate` (`YYYY-MM-DD`), `status`, `finalSource`, `archivedAt`, `ballotId` et un `blockedReason` nullable (`QUORUM_NOT_REACHED` le cas échéant). Appliquer les droits de lecture à chaque projection liée. Le contrat minimal pour Actions est `{ id, reference, title, decisionDate, status }`. La création d’une action liée revalide `status === ADOPTED` et sa date côté serveur, y compris pour une adoption issue de la reprise historique.
- Exemple de création `{"title":"Valider le calendrier"}`. La réponse `201` enveloppe le DTO créé dans `data` avec `status: PENDING`, `finalSource: null` et `ballotId: null`.
- Liste paginée proposée `{ "data": [], "page": { "number": 1, "size": 25, "total": 0 } }`, par `decisionDate` décroissante puis UUID. Vérifier la pagination sur HTTP avec le handler commun qui enveloppe `data`.
- Prévoir `400` pour un champ, filtre ou UUID invalide, `401` pour la session, `403` pour une écriture interdite et `404` pour une ressource absente ou hors périmètre. Proposer `409 DECISION_MEETING_STATE_CONFLICT` hors séance en cours et `409 DECISION_REFERENCE_CONFLICT` pour un conflit de référence retourné au client. Proposer `422 DECISION_AGENDA_MISMATCH` pour un point visible d’une autre réunion.

## Implémentation backend

- Placer les DTO, services et repositories dans `backend/modules/deliberations/` avec le module Scrutins. Utiliser `protectedHandler`, `APP_ORIGIN` sur les écritures et des schémas Zod stricts. Projeter uniquement les champs utiles au frontend.
- Réutiliser `Decision`, `Meeting`, `AgendaProposal`, `Ballot` et `BallotResult`. Dans `runInCommitteeTransaction`, revalider l’acteur, la réunion et le point lié sous le verrou commun. Conserver la FK composite du point et l’unicité de la référence. Enregistrer l’audit de création dans la transaction.
- Partager la projection d’issue avec Scrutins. La clôture écrit la décision, le résultat et les effets associés ensemble. Les décisions définitives sont immuables hors de la commande d’archivage du Sprint 03. Confirmer le traitement des décisions encore en attente lors de la clôture de réunion avec la fiche Réunions, qui exige l’absence de scrutin `OPEN`.

## Recette à livrer

- Tester le président en séance et les refus hors séance ou pour un autre rôle, ainsi que le point d’une autre réunion et la collision de référence.
- Couvrir liste, détail et filtres selon le périmètre Réunions, les issues adoptée/rejetée/sans quorum et la lecture des décisions historiques sans scrutin. Vérifier le contrat remis à Actions et l’audit de création.
- Exécuter `pnpm test:backend` sur la base isolée et transmettre routes, DTO, droits, exemple HTTP et codes d’erreur exacts. [Base de test](../../database/TESTS_BDD.md)

[Réunions](../SPEC_BACKEND_REUNIONS.md) · [Scrutins](SPEC_BACKEND_SCRUTINS.md) · [Actions](SPEC_BACKEND_ACTIONS.md) · [Architecture métier](../../ARCHITECTURE_BACKEND.md#33-scrutins-décisions-représentation) · [MET-11 à MET-17](../../database/REGLES_INTEGRITE.md#43-scrutins-votes-et-décisions-b1-et-b2)
