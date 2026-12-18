# Backend Notifications · Sprint 03

## Organisation

- `backend/modules/notifications/notifications.dto.ts` valide les entrées et définit les DTO JSON.
- `notifications.repository.ts` applique le périmètre personnel, la pagination et les transitions. `notifications.access.ts` vérifie les droits sur les cibles et `notifications.service.ts` construit les projections.
- `notifications.emission.ts` porte le contrat transactionnel commun, partagé par les producteurs. Les fichiers `notifications.reminders*.ts` sélectionnent et revalident les rappels.
- `src/app/api/v1/notifications/` expose les handlers protégés. `backend/jobs/maintenance.ts` exécute les rappels après la purge des sessions.

## Contrat HTTP

| Méthode | Route                                 | Entrée                                                        | Succès                                     |
| ------- | ------------------------------------- | ------------------------------------------------------------- | ------------------------------------------ |
| GET     | `/api/v1/notifications`               | Filtres ci-dessous                                            | `200`, `{ data: NotificationDto[], page }` |
| GET     | `/api/v1/notifications/{id}`          | UUID                                                          | `200`, `{ data: NotificationDetailDto }`   |
| GET     | `/api/v1/notifications/summary`       | Aucun paramètre                                               | `200`, `{ data: NotificationSummaryDto }`  |
| PATCH   | `/api/v1/notifications/{id}`          | UUID et JSON `{ "read": true }` et/ou `{ "archived": false }` | `200`, `{ data: NotificationDetailDto }`   |
| POST    | `/api/v1/notifications/mark-all-read` | Corps vide                                                    | `200`, synthèse actualisée                 |
| DELETE  | `/api/v1/notifications/{id}`          | UUID et corps vide                                            | `204`, retrait terminal                    |

La liste accepte `view=inbox|archived` (défaut `inbox`), `read=true|false` (défaut tous les états) et `category` parmi `MEETINGS`, `AGENDA`, `DECISIONS`, `ACTIONS` et `MINUTES`. `page` commence à 1. `pageSize` vaut 25 par défaut et accepte de 1 à 100. Le total tient compte des filtres. Le tri est décroissant par `createdAt`, puis par UUID. Une page au-delà des résultats contient un tableau vide. Les insertions peuvent déplacer les éléments entre deux pages.

`GET /api/v1/notifications?view=inbox&read=false&category=MEETINGS&page=1&pageSize=25` renvoie par exemple

```json
{
  "data": [
    {
      "id": "96ce57d7-cadd-4510-8cb4-02cffea3254c",
      "kind": "CONVOCATION",
      "category": "MEETINGS",
      "priority": "NORMALE",
      "title": "Convocation : comité scientifique",
      "preview": "Vous êtes convoqué(e) le 2027-01-20 de 10:00 à 11:00.",
      "senderName": "Secrétariat",
      "createdAt": "2027-01-18T09:00:00.000Z",
      "readAt": null,
      "archivedAt": null,
      "target": {
        "type": "MEETING",
        "id": "f06354da-5eb8-4d0e-ad3f-4c1922185108"
      },
      "titleKey": null,
      "messageKey": null,
      "templateValues": null
    }
  ],
  "page": { "number": 1, "size": 25, "total": 1 }
}
```

### DTO et navigation

- `NotificationDto` expose les champs de l’exemple. `id` est un UUID. `kind`, `category` et `priority` utilisent les codes des enums Prisma. `title` et `preview` sont des chaînes. `senderName`, `titleKey` et `messageKey` sont des chaînes nullables. `templateValues` est une valeur JSON nullable. Les instants sont des chaînes ISO 8601 UTC et `readAt` et `archivedAt` sont nullables.
- `NotificationDetailDto` ajoute deux chaînes, `detail` et `context`. La lecture du détail garde l’état actuel. Envoyer `PATCH` avec `{"read":true}` après ouverture si l’interface doit marquer l’avis comme lu. `false` remet la date concernée à `null`. Une transition déjà appliquée conserve la date existante.
- `target` est `null` ou `{ type, id }`. Les types sont `MEETING`, `AGENDA`, `DECISION`, `BALLOT`, `ACTION` et `MINUTES`. Construire un lien local à partir de ce couple et laisser l’API du domaine revérifier l’accès à l’ouverture. Pour une cible devenue inaccessible, le serveur renvoie `target: null`, des textes génériques, un contexte vide et des champs d’émetteur et de traduction à `null`.
- `titleKey`, `messageKey` et `templateValues` sont réservés aux traductions FR, EN et AR. Le client peut résoudre les clés connues de son catalogue et intercaler leurs valeurs autorisées. Utiliser `title`, `preview` et `detail` en repli si une clé manque ou est inconnue. Les producteurs actuels fournissent des textes français. Les avis masqués peuvent être localisés par le client via les libellés génériques du catalogue.

### Synthèse pour la cloche et le tableau de bord

`getNotificationSummary(actor)` et la route `summary` renvoient le même `NotificationSummaryDto`. Le compteur `unreadCount` couvre l’ensemble des avis courants non lus. `recent` contient jusqu’à cinq avis courants, lus ou non, dans le même ordre que la liste. Une boîte vide renvoie

```json
{ "data": { "unreadCount": 0, "recent": [] } }
```

Le POST groupé marque les avis non lus de la boîte courante et renvoie la synthèse après l’écriture. Les avis archivés restent consultables dans la vue `archived`. Les avis retirés disparaissent de la liste, du détail, des archives et de la synthèse.

### Accès et erreurs

Les cinq rôles actifs possèdent `notifications.self`. Le destinataire provient de la session et l’administrateur accède uniquement à sa boîte. Chaque réponse porte `Cache-Control: private, no-store`. Fournir le cookie de session aux lectures et écritures. Pour PATCH, POST et DELETE, fournir un en-tête `Origin` égal à `APP_ORIGIN`.

| HTTP      | Codes et cas                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------- |
| 400       | `VALIDATION_ERROR` pour UUID, filtre, corps ou paramètre invalide. `MALFORMED_JSON` pour un contenu JSON mal formé. |
| 401       | `UNAUTHENTICATED` pour une session absente, expirée, révoquée ou un compte inactif.                                 |
| 403       | `ORIGIN_FORBIDDEN` pour une origine rejetée. `FORBIDDEN` si la capacité manque.                                     |
| 404       | `NOT_FOUND` pour un avis absent, retiré ou attribué à un autre compte.                                              |
| 413 / 415 | Corps trop volumineux ou type de contenu incompatible avec le PATCH JSON.                                           |

Les erreurs utilisent la forme `{ "error": { "code": "NOT_FOUND", "message": "Ressource introuvable.", "requestId": "…" } }`.

## Émission transactionnelle

`emit(tx, notifications)` accepte des données internes et une clé d’occurrence par avis. Il vérifie l’existence des cibles polymorphes et filtre les comptes actifs. PostgreSQL garantit l’unicité `(recipientAccountId, dedupeKey)`. Le retrait conserve la ligne et sa clé, et le rejeu d’une occurrence conserve son état. Générer une clé stable avant le bloc susceptible d’être rejoué, ou la dériver d’une identité stable comme l’UUID du scrutin. Une nouvelle modification effective ou un renvoi volontaire reçoit sa propre clé. Les identifiants d’émetteur et de destinataire ainsi que la clé de déduplication restent internes.

| Événement                  | Types et ciblage                                                                                                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Convocation ou renvoi      | `CONVOCATION` pour les participants actifs. La commande exige au moins un destinataire actif.                                                                                                                                               |
| Modification et annulation | `REUNION_MODIFIEE` pour l’union des participants actifs avant et après changement significatif d’une réunion convoquée. `REUNION_ANNULEE` pour les comptes actifs effectivement convoqués, y compris si l’avis de convocation a été retiré. |
| Agenda                     | `PROPOSITION_AGENDA` aux présidents actifs à la création, puis `REVUE_AGENDA` à l’auteur actif lors de la revue, selon les règles d’auto-notification du producteur.                                                                        |
| Décision                   | `AVIS_DECISION` aux participants actifs pour une décision adoptée ou rejetée, une fois par scrutin définitif.                                                                                                                               |
| Actions                    | `ACTION_ATTRIBUEE` et `ACTION_ECHEANCE_MODIFIEE` au responsable actif d’une action non terminée. `ACTION_REATTRIBUEE` à l’ancien et au nouveau responsables actifs. L’ancien reçoit un texte minimal et une cible nulle.                    |
| Procès-verbaux             | `PV_SIGNATURE` aux présidents, `PV_CORRECTION` aux secrétaires, puis `PV_SIGNE` aux secrétaires et `PV_ARCHIVES` aux archivistes.                                                                                                           |
| Rappels                    | `RAPPEL_REUNION` aux participants actifs, `RAPPEL_ACTION` et `ACTION_EN_RETARD` au responsable actif.                                                                                                                                       |

Le futur service PV appelle `emitMinutesNotifications(tx, { event, minutesId, occurrence, senderAccountId, senderName })` dans la transaction du PV. Les événements sont `submitted`, `returned` et `signed`. Les champs émetteur sont facultatifs. Utiliser une occurrence stable et distincte pour chaque transition réelle, par exemple la version soumise du PV. La politique des cibles PV reprend la fiche Sprint 03 et devra être partagée avec le service propriétaire lors de son intégration.

## Rappels côté serveur

`pnpm jobs:maintenance` lance un passage. L’ordonnanceur de déploiement doit l’appeler chaque minute. Le programme renvoie l’instant d’exécution, la quantité de sessions expirées purgées, `meetingRemindersCreated` et `actionNoticesCreated`. `runMaintenance(now)` et `runNotificationReminders(now)` acceptent une date pour les tests.

- Une réunion `PLANNED` est éligible pour un début strictement futur et au plus distant de 24 heures. PostgreSQL interprète la date et l’heure civiles dans `Africa/Algiers`. La clé de rappel utilise la réunion et son horaire de début local.
- Une action hors `DONE` devient éligible au rappel à 48 heures du début du lendemain local. Dès ce minuit, elle est en retard. Le retard peut être rattrapé à un passage ultérieur. Le rappel et le retard ont chacun une clé dérivée de l’action, de la date civile d’échéance et du type.
- Le verrou transactionnel du comité protège la relecture des statuts et des destinataires juste avant l’insertion. Les clés sont évaluées par destinataire. Revenir au même horaire ou à la même date pour le même destinataire réutilise la même occurrence de rappel.

## Recette Postman

1. Utiliser un environnement de recette avec l’URL dans `{{baseUrl}}` et l’origine autorisée dans `{{appOrigin}}`. Envoyer `POST {{baseUrl}}/api/v1/auth/sign-in` avec le corps JSON de connexion, `Content-Type: application/json` et `Origin: {{appOrigin}}`. Postman conserve le cookie de session dans son gestionnaire de cookies.
2. Se connecter comme secrétaire pour convoquer une réunion planifiée avec un participant actif. Se connecter comme ce participant et ouvrir `GET {{baseUrl}}/api/v1/notifications` puis `GET {{baseUrl}}/api/v1/notifications/summary`.
3. Copier l’UUID d’un avis dans `{{noticeId}}`. Ouvrir son détail, puis envoyer `PATCH /api/v1/notifications/{{noticeId}}` avec `{"read":true,"archived":true}`, le même en-tête `Origin` et un corps JSON. Répéter et comparer les dates. Vérifier sa présence via `?view=archived`.
4. Envoyer `{"read":false,"archived":false}` par PATCH. Envoyer `POST /api/v1/notifications/mark-all-read` avec `Origin` et un corps vide. Vérifier `unreadCount: 0`. Envoyer DELETE avec `Origin` et un corps vide, puis vérifier le `404` sur le détail.
5. Consulter un avis courant depuis un deuxième compte, y compris un administrateur. Vérifier le `404` sur l’UUID du premier et le `403` sur une écriture avec une origine différente.

## Vérification automatisée

La suite `backend/tests/notifications.test.ts` utilise de vraies sessions, les handlers et PostgreSQL via `tests/database/environment.ts`. Elle couvre les six routes, les transitions, les cibles devenues inaccessibles, le rejeu après retrait, les événements PV, le renvoi et l’annulation, les limites horaires, la concurrence et la purge. Les suites existantes Réunions, Agenda, Scrutins et Actions vérifient les contrats des producteurs. La procédure de création des bases isolées est détaillée dans [Tests automatisés PostgreSQL](../database/TESTS_BDD.md).

| Commande                | Résultat                                                                                                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:backend`     | 150 réussis, dont les 11 scénarios Notifications, 0 échec et 0 ignoré.                                                                                                      |
| `pnpm db:test`          | 27 réussis, 0 échec et 0 ignoré.                                                                                                                                            |
| `pnpm build`            | Build Next.js réussi, avec les quatre segments Notifications.                                                                                                               |
| `pnpm jobs:maintenance` | Exécution réussie sur une base de rejeu, avec purge d’une session expirée.                                                                                                  |
| `pnpm check`            | ESLint et validation Prisma réussis. Le contrôle global signale des écarts Prettier hors du lot et des signatures de handlers existants dans les types générés par Next.js. |

Le contrôle TypeScript des sources passe sans les types générés. Prettier passe sur l’ensemble des fichiers de cette livraison.
