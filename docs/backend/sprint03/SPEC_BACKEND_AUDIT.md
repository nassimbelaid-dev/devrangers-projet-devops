# Sprint 03 · Backend du journal d’audit

**Responsable proposé** — Personne 1, avec Notifications. Livrer la consultation du journal par l’administrateur technique et vérifier les traces émises par les mutations des différents lots, y compris le comité déjà intégré.

## Règles métier et accès

- Seul un compte `ADMIN` actif (`audit.read`) consulte le journal. Le service écrit automatiquement les événements rattachés aux mutations sensibles. L’historique est en lecture seule pour tous les comptes et conserve les UUID d’objets même après leur suppression légitime.
- Un événement contient l’instant serveur, le compte acteur lorsqu’il est connu, le code d’opération, le type d’objet, son UUID et un contexte minimal. Pour un acteur système ou une reprise sans acteur connu, conserver `actorAccountId: null`. Les comptes désactivés continuent d’identifier leurs événements historiques.
- Les contextes sont projetés à partir de champs autorisés par opération, par exemple les noms des champs modifiés, un changement d’état ou une provenance d’import. Exclure mots de passe, empreintes, jetons, cookies, clés privées de stockage, corps bruts et votes nominatifs. Le droit d’audit ne donne pas de droit de lecture supplémentaire sur l’objet métier. Séparer les logs techniques et les événements d’audit.

## Routes et données

| Méthode et route           | Entrée                                                                                         | Résultat                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `GET /api/v1/audit-events` | Filtres proposés `from`, `to`, `actorAccountId`, `entityType`, `operation`, `page`, `pageSize` | `200`, liste paginée en ordre chronologique décroissant. |

- DTO proposé avec `id`, `occurredAt`, `actorAccountId`, `operation`, `entityType`, `entityId`, `details` nullable. Si l’UI exige un nom d’acteur, projeter son libellé autorisé sans assimiler le nom actuel à une valeur historique figée.
- Proposition pour les bornes `from` inclusif, `to` exclusif, en ISO 8601. Valider leur ordre, l’UUID acteur et les codes de filtre. Trier par `occurredAt` décroissant puis UUID. Les codes du seed restent consultables avec les codes introduits par les nouveaux services.
- Exemple `GET /api/v1/audit-events?entityType=MEETING&page=1&pageSize=25`. Pour un périmètre sans traces, réponse proposée `{ "data": [], "page": { "number": 1, "size": 25, "total": 0 } }`. Vérifier l’enveloppe sur HTTP et tester les bornes `page >= 1`, `1 <= pageSize <= 100`. Prévoir `400` pour les filtres invalides, `401` pour la session et `403` pour l’accès hors rôle `ADMIN`.

## Implémentation backend

- Créer `backend/modules/audit/` et le handler correspondant. Réutiliser `AuditEvent`, `protectedHandler`, `audit.read` et Zod strict. Le projet protège déjà les événements contre les modifications, suppressions et `TRUNCATE` via des triggers SQL.
- Fournir `record(tx, event)` et l’appeler dans le même `runInCommitteeTransaction` que la mutation. Vérifier comptes et rôles, annuaire, mandats et sièges, réunions et convocations, agenda, décisions et scrutins, actions, documents et versions, PV, archives et imports. Pour le code actuel du comité, vérifier les points d’écriture et brancher `record` là où les traces manquent. Réutiliser les codes déjà stockés lorsqu’ils désignent la même opération, et transmettre le catalogue de codes au frontend.
- Une mutation échouée ou annulée au commit n’écrit pas d’événement de succès. Une répétition de commande sans changement métier ne duplique pas l’événement de changement. Conserver les événements du seed et les dates/acteurs effectivement connus lors de l’import.

## Recette à livrer

- Tester accès par `ADMIN` et refus des quatre autres rôles. Vérifier recherches combinées, bornes de dates, ordre stable, total et pagination.
- Vérifier la présence des traces des mutations du comité et des autres modules, l’atomicité avec le rollback, l’acteur système, la conservation après retrait de la cible et l’absence de données sensibles ou de choix individuels.
- Couvrir les protections historiques avec la recette SQL existante et `pnpm test:backend` sur la base isolée. Transmettre droits, filtres, exemples, DTO et codes d’opération. [Base de test](../../database/TESTS_BDD.md)

[Comité](../COMMITTEE_BACKEND.md) · [Droits du journal](../../ROLES_ET_PERMISSIONS.md#411-journal-daudit) · [MET-30](../../database/REGLES_INTEGRITE.md#46-notifications-et-audit) · [Protections historiques](../../database/PROTECTIONS_SQL.md)
