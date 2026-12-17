# Backend Actions et Kanban

Le module expose les commandes de suivi et la lecture du Kanban à partir de `CommitteeAction`. Le schéma PostgreSQL et les migrations existantes suffisent. La fiche d’intégration couvre les requêtes HTTP utilisables par le frontend.

## Routes et droits

Les routes sont préfixées par `/api/v1/actions`. Chaque requête utilise la session du backend. Les mutations exigent l’en-tête `Origin` égal à `APP_ORIGIN`. Les corps JSON exigent `Content-Type: application/json`.

| Méthode et chemin    | Succès                  | Président et secrétaire                             | Membre                                       |
| -------------------- | ----------------------- | --------------------------------------------------- | -------------------------------------------- |
| `GET /`              | `200`, liste paginée    | Toutes les actions                                  | Ses actions                                  |
| `GET /kanban`        | `200`, colonnes bornées | Toutes les actions, dans la limite de la projection | Ses actions, dans la limite de la projection |
| `GET /{id}`          | `200`, carte            | Toute action                                        | Son action                                   |
| `POST /`             | `201`, carte            | Autorisé                                            | `403`                                        |
| `PATCH /{id}`        | `200`, carte            | Autorisé                                            | `403` sur sa carte                           |
| `PATCH /{id}/status` | `200`, carte            | Autorisé                                            | Autorisé sur sa carte                        |
| `POST /{id}/move`    | `200`, carte            | Autorisé                                            | `403` sur sa carte                           |
| `DELETE /{id}`       | `204`, réponse vide     | Sous réserve de conservation                        | `403` sur sa carte                           |

Une action hors périmètre donne `404` sur toutes les routes ciblant son UUID. Les lectures d’`ADMIN`, d’`ARCHIVIST` et de `MEMBER` sans membre lié renvoient une liste ou des colonnes vides et `404` au détail. Ce périmètre conservateur s’applique dans l’attente de l’arbitrage sur les lectures supplémentaires. Les rôles de séance voient aussi les actions autonomes. Un membre voit ses actions autonomes et celles qui lui sont affectées avec un lien de décision.

## DTO et filtres

Les réponses unitaires, y compris après changement de statut ou déplacement, enveloppent la carte dans `data`.

```json
{
  "data": {
    "id": "a66c00d0-8d5c-447a-b39f-eb943b6fa2bb",
    "title": "Consolider les critères de PFE",
    "description": "",
    "assignee": {
      "id": "83a890ff-367d-44bc-bf2e-f7efd67d6990",
      "fullName": "Samia Ahmed"
    },
    "decision": {
      "id": "9a888d11-caff-409c-b819-03a7111ac034",
      "reference": "DEC-2026-002",
      "title": "Critères de PFE",
      "decisionDate": "2026-11-04",
      "status": "ADOPTED"
    },
    "dueDate": "2026-11-30",
    "priority": "NORMAL",
    "status": "IN_PROGRESS",
    "sortOrder": 2,
    "overdue": false
  }
}
```

`decision` vaut `null` pour une action autonome ou lorsque la décision est hors périmètre. Le filtre `decisionId` respecte la même visibilité. Les échéances utilisent la date civile `YYYY-MM-DD`. Dès minuit à Alger après ce jour, `overdue` vaut `true` pour `TODO` et `IN_PROGRESS`. Il vaut toujours `false` pour `DONE`.

`GET /api/v1/actions` accepte `status`, `assigneeMemberId`, `decisionId`, `dueFrom`, `dueTo`, `page` (1 par défaut) et `pageSize` (25 par défaut, maximum 100). Les bornes de dates sont inclusives. Droits et filtres s’appliquent avant le comptage et la pagination. L’ordre est `TODO`, `IN_PROGRESS`, `DONE`, puis `sortOrder` et UUID au sein de chaque colonne. La réponse a la forme `{ "data": [...], "page": { "number": 1, "size": 25, "total": 42 } }`.

## Corps des commandes

| Commande          | Corps                                                                                                                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Créer             | `title`, `assigneeMemberId`, `dueDate`. Champs facultatifs `description` (chaîne vide par défaut), `priority` (`NORMAL` par défaut), `decisionId` (UUID ou `null`), `status` (`TODO` par défaut).                                              |
| Éditer            | Au moins un champ parmi `title`, `description`, `priority`, `assigneeMemberId`, `dueDate`, `decisionId`. Envoyer `{"decisionId":null}` pour dissocier.                                                                                         |
| Changer le statut | `{"status":"DONE"}`. Toute transition entre `TODO`, `IN_PROGRESS` et `DONE` est permise. Un changement de colonne ajoute la carte en fin de colonne.                                                                                           |
| Déplacer          | `{"status":"IN_PROGRESS","position":0}`. `position` est l’index à partir de zéro dans la colonne cible après retrait de la carte de sa colonne d’origine. Le dernier index d’insertion correspond au nombre de cartes restantes dans la cible. |
| Supprimer         | Requête sans corps.                                                                                                                                                                                                                            |

Les priorités sont `LOW`, `NORMAL` et `HIGH`. Le titre est nettoyé de ses espaces en bordure et contient 1 à 160 caractères, comme dans le formulaire. La description est limitée à 10 000 caractères. Le serveur calcule les rangs. À la création et après toute édition des champs de gestion, un lien doit désigner une décision `ADOPTED` dont la date est antérieure ou égale à l’échéance. Un membre existant peut être responsable avec ou sans compte actif.

## Projection Kanban et rafraîchissement

`GET /api/v1/actions/kanban` renvoie en une seule lecture `{ data: { columnLimit: 100, columns: [...] } }`. Chaque colonne contient `status`, `cards` et `complete`. Les trois colonnes sont présentes, même si elles sont vides. `cards` est trié par `sortOrder` puis UUID. `complete` vaut `false` quand la colonne contient plus de 100 cartes visibles.

L’interface peut calculer `position` à partir des colonnes complètes, dans l’ordre reçu et sans filtre d’affichage. Si la colonne source ou cible est tronquée ou filtrée, désactiver le glisser-déposer pour ces colonnes et garder la commande de statut disponible selon les droits. Après un déplacement ou un changement de statut, recharger le Kanban pour récupérer les nouveaux rangs des colonnes source et cible. Après une création, une édition ou une suppression, recharger la projection et les listes affichées. Sur `ACTION_ORDER_CONFLICT`, recharger le tableau avant de proposer un nouveau déplacement. Une position qui reste valide est appliquée à l’ordre courant sous verrou.

## Erreurs

Les erreurs suivent l’enveloppe commune `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`.

| HTTP         | Code                                          | Cas                                                                                                                       |
| ------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `400`        | `VALIDATION_ERROR`, `MALFORMED_JSON`          | UUID, champ, corps ou filtre invalide, filtre répété, statut inconnu, position négative ou non entière.                   |
| `401`        | `UNAUTHENTICATED`                             | Session absente, expirée ou révoquée.                                                                                     |
| `403`        | `FORBIDDEN`, `ORIGIN_FORBIDDEN`               | Commande interdite sur une carte visible, droit de création absent ou origine incorrecte.                                 |
| `404`        | `NOT_FOUND`                                   | Action absente ou hors périmètre, membre inexistant, décision absente ou inaccessible.                                    |
| `409`        | `ACTION_ORDER_CONFLICT`                       | Position hors des bornes de la colonne cible relue sous verrou.                                                           |
| `409`        | `ACTION_PROTECTED_BY_MINUTES`                 | UUID présent dans la capture d’un PV signé ou archivé.                                                                    |
| `409`        | `ACTION_MINUTES_SNAPSHOT_UNRESOLVED`          | Une capture officielle contient des références inexploitables ou une version inconnue et demande un traitement explicite. |
| `413`, `415` | `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE` | Corps trop volumineux ou type de contenu incompatible.                                                                    |
| `422`        | `ACTION_DECISION_NOT_ADOPTED`                 | Décision rejetée ou en attente, y compris après un scrutin sans quorum.                                                   |
| `422`        | `ACTION_DUE_BEFORE_DECISION`                  | Date d’échéance antérieure à la décision liée.                                                                            |

## Audit, notifications et PV

Les mutations revalident l’acteur sous le verrou du comité, puis valident et écrivent dans une seule transaction. Les écritures métier effectives produisent `ACTION_CREATED`, `ACTION_UPDATED`, `ACTION_REASSIGNED`, `ACTION_STATUS_CHANGED`, `ACTION_MOVED` ou `ACTION_DELETED` dans l’audit.

Les comptes actifs reçoivent `ACTION_ATTRIBUEE` lors de la création d’une action non terminée et `ACTION_ECHEANCE_MODIFIEE` si son échéance change. Une réattribution émet `ACTION_REATTRIBUEE` vers les deux responsables actifs et couvre aussi une édition simultanée de l’échéance. L’avis à l’ancien responsable contient un texte générique, sans lien vers la carte ni indication sur le nouveau responsable ou l’échéance. Les rappels planifiés relèvent du Sprint 03.

Le lecteur partagé `readMinutesActionIds` reconnaît `snapshotVersion: 1` et les UUID de `officialSnapshot.actions[].id`, comme dans le seed. Les vérifications de suppression couvrent tous les PV `SIGNED` et `ARCHIVED` sous le verrou du comité, même lorsque le lien courant avec la décision a changé. Une référence UUID valide protège la carte même si d’autres entrées de la capture sont illisibles. Lorsqu’aucune référence certaine ne suffit à décider et qu’une capture reste incomplète, la suppression est bloquée et le journal technique identifie le PV et sa version. Les mutations de suivi laissent la capture intacte.

Lors de l’implémentation de la signature des PV au Sprint 03, partager `runInCommitteeTransaction` et le lecteur des UUID. La politique pour une action supprimée après la soumission d’un PV et avant sa signature demeure à arbitrer avec le module PV, qui propose une resoumission.

## Recette

Les tests HTTP et PostgreSQL se trouvent dans [`backend/tests/actions.test.ts`](../../backend/tests/actions.test.ts). Exécuter `pnpm test:backend` avec [une base PostgreSQL isolée](../database/TESTS_BDD.md).
