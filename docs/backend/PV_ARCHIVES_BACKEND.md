# Ce qui a été fait pour les modules Procès-verbaux (PV) et Archives :

## 1. Les fichiers créés

- `backend/modules/minutes/minutes.dto.ts` : validation des données reçues (résumé, prochaines étapes, note de correction, version attendue pour signer, filtres) et format renvoyé au frontend.
- `backend/modules/minutes/minutes.repository.ts` : requêtes en base, génération automatique de la référence (`PV-YYYY-XXXX`), capture officielle de la séance (`officialSnapshot`), gestion des droits de lecture, notifications et audit.
- `backend/modules/minutes/minutes.service.ts` : toute la logique métier (créer, modifier le brouillon, soumettre, retourner pour correction, signer, archiver).
- `backend/modules/archives/archives.dto.ts` : validation des filtres de recherche (`type`, `meetingId`, `from`, `to`, `q`, pagination) et format unifié des entrées archivées.
- `backend/modules/archives/archives.repository.ts` : agrégation des décisions, documents et PV archivés, avec normalisation de la recherche (casse, accents et ponctuation retirés) et tri stable.
- `backend/modules/archives/archives.service.ts` : archivage des décisions et des documents, et consultation unifiée des archives.
- `src/app/api/v1/minutes/route.ts` : route `GET` pour lister les PV.
- `src/app/api/v1/minutes/[id]/route.ts` : routes `GET` (détail) et `PATCH` (modifier un brouillon).
- `src/app/api/v1/meetings/[id]/minutes/route.ts` : route `POST` pour créer le PV d'une réunion.
- `src/app/api/v1/minutes/[id]/submit/route.ts` : route `POST` pour soumettre le PV à la signature.
- `src/app/api/v1/minutes/[id]/return/route.ts` : route `POST` pour retourner le PV pour correction.
- `src/app/api/v1/minutes/[id]/sign/route.ts` : route `POST` pour signer le PV.
- `src/app/api/v1/minutes/[id]/archive/route.ts` : route `POST` pour archiver un PV signé.
- `src/app/api/v1/decisions/[id]/archive/route.ts` : route `POST` pour archiver une décision adoptée ou rejetée.
- `src/app/api/v1/documents/[id]/archive/route.ts` : route `POST` pour archiver un document approuvé.
- `src/app/api/v1/archives/route.ts` : route `GET` pour consulter et rechercher dans toutes les archives.
- `backend/tests/minutes-archives.test.ts` : 12 tests automatisés qui vérifient tous les cas.
- `qa/postman/minutes-archives.postman_collection.json` : collection Postman pour tester tout le parcours.

## 2. Ce que ça fait concrètement

- Seule la Secrétaire peut créer un seul PV par réunion (en cours ou clôturée) et le modifier tant qu'il est en `DRAFT`.
- Le Président, la Secrétaire et l’Administrateur voient les PV `DRAFT` et `TO_SIGN`. Les PV `SIGNED` et `ARCHIVED` sont visibles dans le périmètre des réunions, global pour l’Administrateur.
- Pour soumettre un PV (`TO_SIGN`), la réunion doit être clôturée (`CLOSED`), le résumé ne doit pas être vide et au moins un participant doit être présent. À ce moment, une capture officielle de la séance est figée (participants, ordre du jour, décisions, résultats agrégés et actions liées) et le Président reçoit une notification `PV_SIGNATURE`.
- Le Président peut retourner le PV en `DRAFT` avec une note de correction obligatoire (notification `PV_CORRECTION` envoyée à la Secrétaire).
- Le Président signe la version exacte attendue (`expectedVersion`) : le PV passe à `SIGNED`, la réunion passe à `MINUTES_SIGNED` dans la même transaction, et les notifications `PV_SIGNE` (secrétaires) et `PV_ARCHIVES` (archivistes) sont envoyées.
- Seul l'Archiviste peut archiver un PV `SIGNED`, une décision `ADOPTED`/`REJECTED` d'une réunion clôturée/signée (en gardant son statut), ou un document `APPROVED` qui n'est pas lié à une réunion en cours.
- La route `/api/v1/archives` regroupe les trois sources (`DOCUMENT`, `DECISION`, `MINUTES`) avec une recherche insensible à la casse, aux accents et à la ponctuation. Le filtre `MINUTES` inclut aussi les documents de catégorie `MINUTES`.
