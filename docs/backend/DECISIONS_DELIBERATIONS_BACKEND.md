# Ce qui a été fait pour le module Décisions (deliberations) :

## 1. Les fichiers créés

- `backend/modules/deliberations/decisions.dto.ts` : validation des données envoyées (titre, description, point d'ordre du jour facultatif, filtres) et définition du contrat minimal partagé avec le module Actions.
- `backend/modules/deliberations/decisions.repository.ts` : requêtes en base de données (lecture paginée des décisions accessibles, génération automatique et unique des références `DEC-YYYY-XXXX`, dérivation du motif de blocage `QUORUM_NOT_REACHED`, audit).
- `backend/modules/deliberations/decisions.service.ts` : logique métier (création par le Président uniquement pendant une réunion en cours `IN_PROGRESS`, vérification du rattachement à un point d'ordre du jour de la même réunion, revalidation pour Actions).
- `src/app/api/v1/...` : les 3 routes API pour le frontend :
  * `GET /api/v1/decisions` : lister et filtrer les décisions accessibles (par réunion, statut ou recherche texte).
  * `GET /api/v1/decisions/[id]` : consulter le détail d'une décision.
  * `POST /api/v1/meetings/[id]/decisions` : créer une décision en attente (`PENDING`) pendant une séance.
- `backend/tests/decisions.test.ts` : tests d'intégration automatisés couvrant tous les scénarios.
- `qa/postman/decisions.postman_collection.json` : collection Postman prête à l'emploi pour tester les routes.

## 2. Ce que ça fait concrètement

- Création en séance : seul le Président peut créer une décision, et uniquement quand la réunion est démarrée (`IN_PROGRESS`). Elle démarre au statut `PENDING` avec la date de la séance.
- Référence unique : le serveur attribue automatiquement une référence unique au format `DEC-YYYY-XXXX` et gère les conflits éventuels.
- Lien avec l'ordre du jour : une décision peut être rattachée à un point d'ordre du jour, à condition qu'il appartienne bien à la même réunion (sinon erreur 422).
- Visibilité et lecture : seuls les participants autorisés sur la réunion peuvent consulter ses décisions.
- Issues et historique : le module expose fidèlement l'état des décisions (adoptée ou rejetée par scrutin, en attente avec blocage `QUORUM_NOT_REACHED` si le quorum n'est pas atteint, ou reprise historique sans scrutin).
- Partage avec Actions : fournit une fonction dédiée qui vérifie côté serveur qu'une décision est bien `ADOPTED` avant d'y rattacher une action.

## 3. État actuel

Tout est codé, vérifié (`pnpm check`) et validé par les tests d'intégration (`pnpm test:backend`).
