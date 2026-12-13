# Ce qui a été réalisé pour le module Agenda (Ordre du jour)

---

## 1. Les fichiers créés

### Module backend

- `backend/modules/agenda/agenda.dto.ts` : validation stricte des données envoyées (titre, description, décision de revue, motif de rejet, liste d'identifiants pour l'ordre) et format des réponses.
- `backend/modules/agenda/agenda.repository.ts` : requêtes vers la base de données (lecture de l'ordre officiel, liste paginée des propositions, filtres par statut ou recherche, notifications et journal d'audit).
- `backend/modules/agenda/agenda.service.ts` : toute la logique métier (création de proposition, édition, validation/rejet, réordonnancement et retrait).

### Routes API

`src/app/api/v1/...` : les 6 fichiers de routes API pour le frontend :

| Route                                                | Description                                                                       |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| `GET /api/v1/meetings/[id]/agenda`                   | récupérer l'ordre du jour officiel (uniquement les points validés, dans l'ordre). |
| `PUT /api/v1/meetings/[id]/agenda/order`             | réordonner les points validés.                                                    |
| `POST /api/v1/meetings/[id]/agenda-proposals`        | proposer un nouveau point sur une réunion.                                        |
| `GET /api/v1/agenda-proposals`                       | lister et filtrer les propositions d'une réunion (paginé).                        |
| `GET / PATCH / DELETE /api/v1/agenda-proposals/[id]` | voir, modifier ou retirer une proposition.                                        |
| `POST /api/v1/agenda-proposals/[id]/review`          | valider ou rejeter une proposition.                                               |

### Tests

- `backend/tests/agenda.test.ts` : tests automatisés qui vérifient tous les droits, erreurs et cas limites.
- `qa/postman/agenda.postman_collection.json` : collection Postman prête à importer pour tester les endpoints à la main.

---

## 2. Ce que le code fait concrètement

### Propositions et modifications

Le Président, le Secrétaire et les Membres invités (titulaires ou suppléants) peuvent proposer un point tant que la réunion est au statut `PLANNED`. Seul l'auteur d'une proposition peut la modifier ou la retirer (et uniquement si elle est encore `PROPOSED` ou `REJECTED`, et non liée à une décision ou pièce jointe).

### Visibilité par rôle

Les participants invités (`PRESIDENT`, `SECRETARY`, `MEMBER`) voient toutes les propositions de la réunion (en attente, validées, rejetées). Un non-invité est bloqué (`404`). L'Archiviste (sur les réunions clôturées) et l'Admin ne voient que les points validés (`APPROVED`).

### Validation et rejet

Seul le Président peut examiner un point (`APPROVED` ou `REJECTED`). S'il rejette, un motif non vide est obligatoire. S'il approuve, le point reçoit automatiquement le rang suivant dans l'ordre du jour officiel.

### Réordonnancement

Tant que la réunion est `PLANNED`, le Président peut changer l'ordre des points validés. Le serveur vérifie que la liste envoyée contient exactement tous les points approuvés de cette réunion (sans oubli, sans doublon, ni point d'une autre réunion).

### Verrouillage automatique

Dès que la réunion démarre (`IN_PROGRESS`) ou est annulée (`CANCELLED`), toute création, modification, revue, réordonnancement ou suppression est bloquée (`409 AGENDA_LOCKED`).

### Notifications et traçabilité

Chaque action est enregistrée dans l'audit. Une nouvelle proposition notifie les présidents actifs, et la décision du président notifie l'auteur de la proposition. Les transactions évitent les conflits si le président valide un point exactement au moment où la réunion démarre.

---

## 3. Résultat

Tous les tests passent sans erreur (`pnpm test:backend`) et le code est validé (`pnpm check`).
