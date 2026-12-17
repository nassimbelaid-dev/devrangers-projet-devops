# Sprint 02 · Backend des actions et du Kanban

**Responsable proposé** — Personne 2, avec Documents et fichiers. Livrer le suivi des affectations, des échéances et du Kanban. Utiliser dès le début du sprint le contrat de décision adoptée fourni par la personne 1.

## Règles métier et accès

- `PRESIDENT` et `SECRETARY` (`actions.manage`) ont les mêmes droits de création, édition, affectation, changement de statut, déplacement et suppression selon les règles de conservation. Un compte `MEMBER` (`actions.updateOwnStatus`) ne lit que les actions qui lui sont affectées et n’en modifie que le statut. La capacité de gestion reste réservée aux deux rôles de séance. Confirmer le périmètre de lecture des autres comptes et des actions hors affectation avant de publier les lectures correspondantes.
- Une action a un responsable membre existant, une échéance civile, un statut et une priorité. Elle peut être autonome. En présence d’un lien, la décision doit être `ADOPTED` et `decisionDate <= dueDate`. Revalider le couple décision/échéance après chaque édition partielle. Un membre sans compte actif peut rester responsable, seuls les avis exigent un destinataire actif.
- Le serveur gère `sortOrder`, y compris lorsqu’un changement de statut déplace une carte. Le retard est dérivé pour les actions hors `DONE` après la fin du jour `dueDate` dans `Africa/Algiers`.
- Le suivi continue après la clôture de séance et la signature ou l’archivage du PV. Refuser une suppression si l’identifiant de l’action figure dans la capture d’un PV `SIGNED` ou `ARCHIVED`, même si la décision liée a changé depuis. Préserver la capture lors des mutations. Le cas d’une action supprimée entre soumission et signature reste à confirmer avec le module PV. Les captures historiques sans identifiants exploitables sont signalées pour traitement explicite.

## Routes et données

| Méthode et route                    | Entrée                                                                                                                          | Résultat                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `GET /api/v1/actions`               | Filtres proposés `status`, `assigneeMemberId`, `decisionId`, `dueFrom`, `dueTo`, `page`, `pageSize`                             | `200`, liste accessible et paginée. Prévoir une projection bornée des colonnes pour le Kanban.  |
| `GET /api/v1/actions/{id}`          | UUID de l’action                                                                                                                | `200`, détail autorisé.                                                                         |
| `POST /api/v1/actions`              | `title`, `assigneeMemberId`, `dueDate`, puis `description`, `priority`, `decisionId`, `status` facultatifs                      | `201`, action créée avec rang serveur.                                                          |
| `PATCH /api/v1/actions/{id}`        | Au moins un champ parmi `title`, `description`, `priority`, `assigneeMemberId`, `dueDate`, `decisionId` (`null` pour dissocier) | `200`, action mise à jour.                                                                      |
| `PATCH /api/v1/actions/{id}/status` | `{"status":"DONE"}` ou `TODO`, `IN_PROGRESS`                                                                                    | `200`, action avec statut et rang résultants.                                                   |
| `POST /api/v1/actions/{id}/move`    | `status` et `position` entière dans la colonne cible                                                                            | `200`, carte déplacée. Communiquer à l’UI le contrat de rafraîchissement des colonnes touchées. |
| `DELETE /api/v1/actions/{id}`       | Sans corps                                                                                                                      | `204`, suppression autorisée.                                                                   |

- DTO proposé avec `id`, `title`, `description`, `assignee` (`id`, `fullName`), `decision` nullable selon le périmètre de lecture, `dueDate`, `priority`, `status`, `sortOrder` et `overdue`. `dueDate` utilise `YYYY-MM-DD`. Les priorités sont `LOW`, `NORMAL`, `HIGH`. Par défaut, une action est `NORMAL` et `TODO`.
- La réponse au `PATCH /status` enveloppe dans `data` la carte avec son statut et son rang serveur. Pour la liste, appliquer les filtres avant total et pagination (`pageSize` par défaut 25, maximum 100). L’ordre du Kanban est `sortOrder` puis UUID par colonne. Confirmer la borne et le contrat HTTP de la projection Kanban pour préserver un ordre complet sur les colonnes rendues.
- `400` pour un UUID, un filtre, un corps ou un statut invalide, `401` pour la session, `403` pour une écriture interdite sur une action visible et `404` pour un objet absent ou hors périmètre. Proposer `422 ACTION_DECISION_NOT_ADOPTED` et `422 ACTION_DUE_BEFORE_DECISION` pour les invariants du lien, `409 ACTION_PROTECTED_BY_MINUTES` pour la conservation et `409 ACTION_ORDER_CONFLICT` pour une position devenue invalide.

## Implémentation backend

- Créer `backend/modules/actions/` et les handlers sous `src/app/api/v1/actions/`. Utiliser `protectedHandler`, Zod strict, `APP_ORIGIN` pour les mutations et `runInCommitteeTransaction` avec revalidation de l’acteur. Réutiliser `CommitteeAction`, `Decision` et `Member`.
- Relire l’action, le responsable, la décision et les colonnes affectées sous le verrou commun. Calculer puis écrire les rangs des colonnes touchées atomiquement, avec un ordre stable pour les rangs existants. Pour une suppression, vérifier les captures versionnées de `MeetingMinutes` sous le même verrou que la signature.
- Écrire l’audit et les avis dans la transaction. Pour une action non terminée, émettre `ACTION_ATTRIBUEE` au compte actif affecté ou `ACTION_ECHEANCE_MODIFIEE` au responsable actif si l’échéance change. Lors d’une réattribution, émettre `ACTION_REATTRIBUEE` à l’ancien et au nouveau responsable s’ils sont actifs. Minimiser le contenu adressé à l’ancien responsable. Les rappels planifiés sont traités par Notifications au Sprint 03.

## Recette à livrer

- Tester les mêmes opérations de gestion pour le président et la secrétaire. Tester un membre affecté sur `/status`, l’interdiction de changer l’échéance ou le rang et le refus d’accès à la carte d’un autre membre.
- Tester création autonome, lien à une décision adoptée, égalité des dates, échéance antérieure, décisions rejetées et en attente sans quorum. Tester le passage à `DONE` et les limites de journée à Alger.
- Tester déplacements entre colonnes concurrents, réattribution avec audit et avis, refus de suppression dans un PV signé puis archivé, et suivi d’une action sans modification de la capture.
- Exécuter `pnpm test:backend` sur la base isolée. Livrer les DTO, payloads, codes d’erreur et droits par commande. [Base de test](../../database/TESTS_BDD.md)

[Contrat HTTP et livrable Actions/Kanban](../ACTIONS_KANBAN_BACKEND.md) · [Décisions](SPEC_BACKEND_DECISIONS.md) · [PV et archives](../sprint03/SPEC_BACKEND_PV_ARCHIVES.md) · [MET-18 et MET-19](../../database/REGLES_INTEGRITE.md#44-actions-de-suivi) · [Dictionnaire des actions](../../database/DICTIONNAIRE_DONNEES.md#213-actions--committeeaction)
