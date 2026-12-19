# Ce qui a été fait pour le module Tableau de bord (dashboard) :

## 1. Les fichiers créés

- `backend/modules/dashboard/dashboard.dto.ts` : définition des types de sortie de l'aperçu (réunions à venir, membres actifs, actions par statut et échéances, décisions par statut, notifications non lues et récentes).
- `backend/modules/dashboard/dashboard.repository.ts` : requêtes d'agrégation Prisma/PostgreSQL sur les 5 domaines, calcul de la date civile de référence dans le fuseau `Africa/Algiers`, et réutilisation des politiques de visibilité existantes (`buildVisibilityWhere`).
- `backend/modules/dashboard/dashboard.service.ts` : exécution de toutes les lectures dans une transaction `RepeatableRead` à partir d'une référence temporelle unique (`now`), pour garantir que les compteurs et les extraits sont 100 % cohérents entre eux.
- `src/app/api/v1/dashboard/overview/route.ts` : route unique `GET /api/v1/dashboard/overview`, protégée par `protectedHandler`, avec l'en-tête `Cache-Control: private, no-store`.
- `backend/tests/dashboard.test.ts` : 20 tests d'intégration qui couvrent la sécurité HTTP, les 5 rôles, les réunions accessibles/inaccessibles, les bornes de mandats, l'isolation des actions, le calcul de retard à Alger, les décisions sans quorum et l'isolation des notifications.
- `qa/postman/dashboard.postman_collection.json` : collection Postman pour tester l'endpoint avec un appel non authentifié (`401`), `PRESIDENT`, `ADMIN` et `ARCHIVIST`.

## 2. Ce que ça fait concrètement

- Une seule route (`GET /api/v1/dashboard/overview`) renvoie tout l'aperçu du compte connecté, sans table dédiée en base de données.
- Les filtres métier sont appliqués avant de compter et de limiter. Les agrégats Réunions, Actions et Décisions de `ADMIN` sont globaux, même si son compte n’est pas rattaché à un membre. Les notifications restent personnelles.
- **Réunions** : compte toutes les réunions `PLANNED` accessibles à partir de la date du jour à Alger (`Africa/Algiers`) et retourne les 3 premières (triées par date, heure puis UUID).
- **Membres actifs** : compte les membres distincts ayant un mandat dont les bornes (`startDate` / `endDate`) incluent la date du jour.
- **Actions** : compte les actions par statut (`TODO`, `IN_PROGRESS`, `DONE`) — limitées à la propre affectation pour un `MEMBER` — et renvoie les 4 prochaines échéances hors `DONE` avec le booléen `overdue` calculé selon la date civile d'Alger.
- **Décisions** : compte les décisions par statut (`PENDING`, `ADOPTED`, `REJECTED`) dans le périmètre des réunions autorisées. Une décision bloquée faute de quorum reste `PENDING`.
- **Notifications** : compte uniquement les notifications non lues actives (ni archivées, ni supprimées) de la boîte personnelle du compte connecté et renvoie les 5 plus récentes.

## 3. Point technique résolu dans les tests

- Pour nettoyer les tables protégées par les triggers PostgreSQL (`protect_ballot_child` et `reject_history_mutation`) dans `beforeEach`, les tests utilisent `SET session_replication_role = 'replica'` uniquement le temps du `TRUNCATE ... CASCADE`, puis remettent `'origin'` dans un bloc `finally`.
- Les valeurs des enums PostgreSQL `NotificationKind`, `NotificationCategory`, `NotificationPriority` et `NotificationTargetType` sont mappées en minuscules (ex: `pv-signature`, `pv-archives`, `minutes`, `normale`) dans les insertions SQL brutes.
- Résultat final : **192/192 tests passent** sur la base PostgreSQL de test isolée.
