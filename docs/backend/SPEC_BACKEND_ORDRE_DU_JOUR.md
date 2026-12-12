# Semaine 01 · Backend de l’ordre du jour

**Responsable proposé** — Personne 2, avec le module Réunions. Livrer le cycle des propositions et une seule projection de l’ordre du jour officiel, utilisée par les écrans **Ordre du jour** et **Réunions**.

## Règles métier et accès

| Opération                  | Rôle et conditions                                                                                                                                                                                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Consulter l’ordre officiel | Tout compte actif avec `agenda.readValidated`, dans une réunion accessible. Seuls les points `APPROVED` figurent dans cette projection.                                                                                                                                                                 |
| Consulter les propositions | Président, secrétaire, membre titulaire ou suppléant avec `agenda.readProposals`. Ils peuvent lire les trois états, y compris les propositions des autres membres, dans les réunions auxquelles ils ont accès. L’admin et l’archiviste voient les points approuvés dans leur périmètre de réunion.      |
| Proposer                   | Président, secrétaire, membre titulaire ou suppléant avec `agenda.propose`, dans une réunion accessible en `PLANNED`. Le service attribue `authorMemberId` à partir du membre lié à la session et initialise le statut à `PROPOSED`.                                                                    |
| Modifier ou retirer        | Seul l’auteur peut modifier ou retirer sa propre proposition en `PROPOSED` ou `REJECTED`, dans une réunion accessible et planifiée. Le retrait exige qu’aucune décision ni autre référence métier ne dépende de la proposition. Conserver les références historiques dans l’audit et les notifications. |
| Valider ou rejeter         | Le président seul (`agenda.review`) examine un point en attente dans une réunion planifiée, y compris un point proposé par la secrétaire. Le service renseigne le relecteur à partir de la session et la date de revue. Toute décision `REJECTED` exige un motif non vide après retrait des espaces.    |
| Réordonner                 | Le président seul (`agenda.review`) change l’ordre des points `APPROVED` tant que la réunion est `PLANNED`. Le serveur contrôle que chaque point appartient à la réunion.                                                                                                                               |

Toute écriture est verrouillée dès que la réunion quitte `PLANNED`, qu’elle démarre ou qu’elle soit annulée. Les lectures historiques restent limitées par la politique de la réunion. Le rôle `MEMBER` couvre les titulaires et les suppléants. Les actions d’auteur et de relecteur exigent un membre réellement lié au compte. Le droit de lire une proposition d’autrui ne donne pas le droit de la modifier ou de la retirer.

## Routes à livrer en semaine 01

| Méthode et route                              | Entrée                                                                                                       | Résultat                                            |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| `GET /api/v1/meetings/{id}/agenda`            | UUID de la réunion                                                                                           | `200`, ordre officiel complet, dans l’ordre.        |
| `GET /api/v1/agenda-proposals`                | `meetingId` obligatoire. Filtres proposés `status` et `q` (titre ou description), avec `page` et `pageSize`. | `200`, propositions autorisées et pagination.       |
| `GET /api/v1/agenda-proposals/{id}`           | UUID de la proposition                                                                                       | `200`, détail autorisé.                             |
| `POST /api/v1/meetings/{id}/agenda-proposals` | `title` obligatoire, `description` facultative                                                               | `201`, proposition créée.                           |
| `PATCH /api/v1/agenda-proposals/{id}`         | Au moins un champ parmi `title` et `description`                                                             | `200`, proposition modifiée.                        |
| `POST /api/v1/agenda-proposals/{id}/review`   | `{ "decision": "APPROVED" }` ou `{ "decision": "REJECTED", "reviewNote": "Motif du rejet" }`                 | `200`, proposition révisée, avec rang si approuvée. |
| `PUT /api/v1/meetings/{id}/agenda/order`      | `{ "proposalIds": [...] }`, liste ordonnée de tous les points approuvés de cette réunion                     | `200`, ordre officiel après mise à jour.            |
| `DELETE /api/v1/agenda-proposals/{id}`        | UUID de la proposition, sans corps                                                                           | `204` si le retrait est autorisé.                   |

### Contrat des données

- Le DTO de proposition proposé contient `id`, `meetingId`, `title`, `description`, `status`, `author` sous la forme `{ id, fullName }`, `reviewer` sous la même forme ou `null`, `reviewNote`, `reviewedAt`, `createdAt`, `sortOrder` et les métadonnées des pièces dont la lecture est autorisée. Le service détermine l’auteur, le relecteur, les dates, le statut et le rang. Rejeter ces champs dans les corps de création et d’édition, qui acceptent uniquement le contenu.
- Dans les réponses, utiliser les UUID et les enums Prisma. Les instants sont en ISO 8601 UTC. Utiliser les enveloppes `{ "data": ... }` et, pour la liste paginée, `{ "data": [], "page": { "number": 1, "size": 25, "total": 0 } }` avec `page >= 1` et `pageSize` entre 1 et 100. Tester la forme sur HTTP, car le handler existant enveloppe son champ `data` automatiquement.
- L’ordre officiel trie par `sortOrder` puis par un critère stable, par exemple date de création et UUID. À l’approbation, allouer le rang suivant sous le verrou commun. Au réordonnancement, valider l’ensemble exact des identifiants approuvés et enregistrer les rangs dans une seule transaction. La liste des propositions utilise un tri stable par date de création et UUID.
- Rejeter un titre vide après retrait des espaces, un motif de rejet vide, un identifiant invalide ou répété et un champ inconnu avec `400`. Utiliser `401` pour la session, `403` pour un rôle, un auteur ou une origine interdits et `404` pour une réunion ou une proposition absente ou hors périmètre de lecture. Codes proposés en `409` pour une réunion figée (`AGENDA_LOCKED`), une proposition déjà examinée (`AGENDA_ALREADY_REVIEWED`), un retrait lié à une autre donnée métier (`AGENDA_PROPOSAL_REFERENCED`) ou une liste de réordonnancement devenue périmée (`AGENDA_ORDER_CONFLICT`). Exposer l’enveloppe d’erreur commune et documenter les codes transmis au frontend.

## Implémentation backend

- Créer `backend/modules/agenda/` pour les DTO, services et repositories. Ajouter les handlers sous `src/app/api/v1/agenda-proposals/` et `src/app/api/v1/meetings/`. Utiliser `protectedHandler` et les capacités `agenda.*` avec le cookie de session, le contrôle `APP_ORIGIN` sur les écritures et des schémas Zod stricts.
- Réutiliser `AgendaProposal`, `Meeting`, `Member`, `StoredFile`, `Notification` et `AuditEvent`. Filtrer par réunion accessible avant d’appliquer les filtres, totaux et pagination. Partager la politique d’accès Réunions et la projection officielle. Les points restent dans `agenda_proposals` et sont lus à la demande par le module Réunions.
- Dans `runInCommitteeTransaction`, revalider l’acteur, les droits sur la réunion, son statut et la proposition cible avant toute écriture. Sérialiser notamment validation et démarrage de réunion, réordonnancement et changement de statut. Vérifier les références avant un retrait, mapper les conflits de clés étrangères et préserver l’historique.
- Tracer les opérations sensibles dans `AuditEvent` avec l’acteur, l’instant, l’opération et la cible. Émettre `PROPOSITION_AGENDA` aux présidents actifs à la création et `REVUE_AGENDA` au compte actif lié à l’auteur lors de la revue. Utiliser une occurrence stable par mutation et destinataire. La mutation, l’audit et l’émission sont atomiques. La lecture via un lien de notification revérifie le périmètre.

## Pièces jointes et opérations à confirmer

- Les pièces jointes dépendent du stockage privé prévu en semaine 02. Prévoir `POST /api/v1/agenda-proposals/{id}/attachments` en multipart sous les mêmes conditions d’écriture que la proposition et `GET /api/v1/files/{id}/content` avec le contrôle du parent. Le plafond est de cinq pièces de 10 Mio chacune. Les formats observés sont PDF, DOC, DOCX, PNG, JPG et TXT. Valider la taille réelle, le MIME et le contenu. Projeter les métadonnées autorisées et garder la clé de stockage privée.
- `DELETE /api/v1/agenda-proposals/{id}/attachments/{fileId}` dépend des règles de retrait et de conservation à confirmer. Une référence de pièce existante doit être traitée par le parcours de retrait autorisé. Une proposition dont le retrait est bloqué par une référence conserve ses données.
- La resoumission d’un point rejeté, la remise en attente par le président et un éventuel accès élargi de l’admin ou de l’archiviste restent à arbitrer. En semaine 01, l’édition de contenu conserve le statut et la revue traite les propositions `PROPOSED`. Un enchaînement supplémentaire devra passer par une commande métier explicite.

## Recette à livrer

Placer les tests d’intégration dans `backend/tests/` et les exécuter sur la base de test isolée avec `pnpm test:backend`. [Configuration de la base de test](../database/TESTS_BDD.md)

- Un titulaire et un suppléant voient les propositions d’autrui dans une réunion accessible, y compris les rejetées. Un non-invité est refusé. L’admin et l’archiviste restent limités aux points validés dans leurs réunions accessibles.
- La secrétaire peut proposer et éditer son propre point sous son identité. Elle ne peut pas le valider. Le président peut le rejeter avec un motif et le refus d’un motif composé d’espaces est testé.
- Vérifier que les points approuvés seuls apparaissent dans l’ordre officiel et dans le détail de la réunion. Tester un réordonnancement nominal et un autre avec un point d’une réunion différente, un doublon ou un point approuvé manquant.
- Tester le retrait par l’auteur, le refus pour un tiers, pour un point approuvé ou référencé et après démarrage ou annulation. Tester une revue concurrente avec un démarrage et vérifier la cohérence atomique de l’audit et des notifications.
- Transmettre les DTO, les exemples de création, revue et ordre, ainsi que les codes d’erreur exacts.

[Fiche Réunions et Présences](SPEC_BACKEND_REUNIONS.md) · [Droits sur l’ordre du jour](../ROLES_ET_PERMISSIONS.md#43-ordre-du-jour-collaboratif) · [MET-08, MET-09, MET-21, MET-22 et MET-26 à MET-30](../database/REGLES_INTEGRITE.md) · [Architecture backend](../ARCHITECTURE_BACKEND.md) · [Schéma Prisma](../../prisma/schema.prisma)
