# Ce qui a été fait pour le module Scrutins (Ballots) :

## 1. Les fichiers créés

- `backend/modules/deliberations/ballots.dto.ts` : validation des seuils (entre 1 et 100 % avec au plus 2 décimales), du choix de vote (`FOR`, `AGAINST`, `ABSTAIN`) et formats renvoyés au frontend.
- `backend/modules/deliberations/ballots.repository.ts` : requêtes en base, calcul exact du quorum et de la majorité, résolution des sièges représentés (titulaire ou suppléant), enregistrement du résultat final, captures de séance et notifications.
- `backend/modules/deliberations/ballots.service.ts` : règles métier (ouvrir un scrutin, modifier les seuils, voter/retirer son vote, clôturer le scrutin et mettre à jour la décision).
- `src/app/api/v1/ballots/route.ts` : route `GET` pour lister et filtrer les scrutins accessibles.
- `src/app/api/v1/ballots/[id]/route.ts` : route `GET` pour voir le détail d'un scrutin, son vote personnel et le résultat.
- `src/app/api/v1/decisions/[id]/ballot/route.ts` : route `POST` pour ouvrir un scrutin sur une décision en attente.
- `src/app/api/v1/ballots/[id]/thresholds/route.ts` : route `PATCH` pour modifier les seuils de quorum ou de majorité tant que le scrutin est ouvert.
- `src/app/api/v1/ballots/[id]/my-vote/route.ts` : routes `PUT` et `DELETE` pour déposer, modifier ou retirer son propre vote.
- `src/app/api/v1/ballots/[id]/close/route.ts` : route `POST` pour clôturer le scrutin et figer le résultat.
- `backend/tests/ballots.test.ts` : tests automatisés qui vérifient tous les cas.
- `qa/postman/ballots.postman_collection.json` : collection Postman pour tester les routes.

## 2. Ce que ça fait concrètement

- Ouverture et seuils : seul le Président peut ouvrir un scrutin (`OPEN`) sur une décision en attente pendant une réunion en cours (`IN_PROGRESS`). Un seul scrutin est autorisé par décision. Les seuils (60 % quorum et 50 % majorité par défaut) sont modifiables tant que le scrutin est ouvert.
- Qui peut voter : un participant présent (`attendance = true`) avec un mandat valide sur un siège actif. Le titulaire est prioritaire sur le suppléant (le suppléant ne vote que si le titulaire est absent ou le siège vacant).
- Changement de présence : si la présence d'un représentant change pendant la séance, ses votes en cours sont automatiquement supprimés sur tous les scrutins ouverts de la réunion, sans restauration automatique s'il revient.
- Confidentialité : chacun ne voit que son propre vote (`myVote`). Les choix individuels des autres membres ne sont jamais exposés ni enregistrés dans l'audit (même pour l'Admin ou le Président).
- Clôture et calcul : à la clôture, le code calcule le quorum et la majorité. Si le quorum n'est pas atteint (`QUORUM_NOT_REACHED`), la décision reste en attente (`PENDING`). Sinon, la décision passe à `ADOPTED` ou `REJECTED` (une égalité donne `REJECTED`) et une notification `AVIS_DECISION` est envoyée aux participants.
- Blocage de réunion : tant qu'un scrutin est ouvert, il est impossible de clôturer la réunion.
