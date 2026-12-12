# Sprint 03 · Backend des procès-verbaux et des archives

**Responsable proposé** — Personne 2, avec le Tableau de bord. Livrer le parcours de rédaction, correction, signature et archivage des PV, puis la consultation commune des archives de documents, décisions et PV.

## Règles métier et accès

| Opération                 | Rôle et conditions                                                                                                                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Créer, éditer             | La secrétaire (`minutes.draft`) crée un seul PV par réunion `IN_PROGRESS` ou `CLOSED`, puis édite uniquement `DRAFT`. La prévisualisation du brouillon utilise les données de séance courantes. |
| Soumettre / resoumettre   | La secrétaire soumet un `DRAFT` de réunion `CLOSED`, avec résumé non blanc et au moins un participant présent. Capturer les données officielles, versionner et passer à `TO_SIGN`.              |
| Retourner pour correction | Le président (`minutes.review`) retourne un `TO_SIGN` de réunion `CLOSED` vers `DRAFT` et renseigne `returnedAt`. Confirmer si `correctionNote` doit être obligatoire.                          |
| Signer                    | Le président signe la version soumise attendue d’un `TO_SIGN` de réunion `CLOSED`. La signature métier authentifiée réutilise la capture et fait passer la réunion à `MINUTES_SIGNED`.          |
| Archiver                  | L’archiviste (`archives.archive`) archive un PV `SIGNED`, une décision `ADOPTED` ou `REJECTED` de réunion `CLOSED`/`MINUTES_SIGNED`, ou un document éligible selon MET-25.                      |

- Seuls le président et la secrétaire lisent `DRAFT` et `TO_SIGN`. Les cinq rôles peuvent lire `SIGNED` et `ARCHIVED` dans leur périmètre d’objet. Les archives de décisions et de documents conservent leurs politiques d’origine. La liste, le détail, la recherche et l’impression utilisent les mêmes droits.
- Renseigner l’identité et l’instant d’archivage côté serveur. Préserver le contenu, les versions et les résultats. Aucun désarchivage ni suppression ordinaire des objets archivés. Un document doit être visible et éligible. Exclure les documents de séance `IN_PROGRESS` et confirmer les cas ouverts, dont le rattachement à une réunion `PLANNED`, avant de les exposer.

## Routes et données

| Méthode et route                      | Entrée                                                                      | Résultat                                                                   |
| ------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `GET /api/v1/minutes`                 | Filtres proposés `status`, `meetingId`, `page`, `pageSize`                  | `200`, PV visibles et pagination.                                          |
| `GET /api/v1/minutes/{id}`            | UUID du PV                                                                  | `200`, brouillon prévisualisable ou capture officielle autorisée.          |
| `POST /api/v1/meetings/{id}/minutes`  | `summary` et `nextSteps` facultatifs pour initialiser le brouillon          | `201`, PV `DRAFT`.                                                         |
| `PATCH /api/v1/minutes/{id}`          | Au moins un champ parmi `summary` et `nextSteps`                            | `200`, brouillon mis à jour.                                               |
| `POST /api/v1/minutes/{id}/submit`    | Sans notes nouvelles, issues du brouillon enregistré                        | `200`, PV `TO_SIGN` et version soumise.                                    |
| `POST /api/v1/minutes/{id}/return`    | `correctionNote` selon l’arbitrage                                          | `200`, PV `DRAFT`.                                                         |
| `POST /api/v1/minutes/{id}/sign`      | `{"expectedVersion":3}`                                                     | `200`, PV `SIGNED` avec signature et capture soumise dans `data`.          |
| `POST /api/v1/minutes/{id}/archive`   | Sans corps                                                                  | `200`, PV `ARCHIVED`.                                                      |
| `POST /api/v1/decisions/{id}/archive` | Sans corps                                                                  | `200`, décision avec métadonnées d’archivage, statut de décision conservé. |
| `POST /api/v1/documents/{id}/archive` | Sans corps                                                                  | `200`, document `ARCHIVED`.                                                |
| `GET /api/v1/archives`                | Filtres proposés `type`, `meetingId`, `from`, `to`, `q`, `page`, `pageSize` | `200`, entrées accessibles avec total et pagination.                       |

- DTO PV proposé avec `id`, `meetingId`, `reference`, `status`, `version`, `summary`, `nextSteps`, `correctionNote`, `updatedAt`, `submittedAt`, `returnedAt`, `signedAt`, `archivedAt`, identités affichables et une projection de la séance. Utiliser `snapshotVersion` pour interpréter la capture, distincte de `version` qui identifie la révision du PV. Confirmer l’attribution des références. Préserver les informations historiques inconnues à `null`.
- Dans Archives, proposer `{ type, id, meetingId, title, reference, archivedAt }`, avec types stables `DOCUMENT`, `DECISION`, `MINUTES` et réunion nullable pour les documents autonomes. Le filtre d’écran « Procès-verbal » inclut les PV métier ainsi que la catégorie documentaire `DocumentType.MINUTES`. Confirmer sa représentation HTTP. Rechercher les titres et références autorisés et, pour un PV officiel, les données de la capture. Normaliser casse, accents et ponctuation. Trier par instant d’archivage décroissant puis type et UUID pour un ordre stable entre entités.
- Enveloppes communes, filtres puis total et pagination (`pageSize` par défaut 25, max 100). `400` pour corps et filtres invalides, `401` pour la session, `403` pour l’opération interdite sur objet visible et `404` pour l’objet absent ou hors périmètre. Proposer `409 MINUTES_ALREADY_EXISTS`, `409 MINUTES_STATE_CONFLICT`, `409 MINUTES_VERSION_CONFLICT`, `409 ARCHIVE_NOT_ELIGIBLE` et `422 MINUTES_SUBMISSION_REQUIREMENTS` pour résumé ou présences insuffisants.

## Implémentation backend

- Créer `backend/modules/minutes/` et `backend/modules/archives/`. Utiliser `protectedHandler`, les capacités déclarées, Zod strict et `runInCommitteeTransaction`. Conserver les commandes d’archive dans les services propriétaires, avec agrégation en lecture par le module Archives, sans table supplémentaire.
- Dans la soumission, revalider l’acteur, verrouiller réunion puis PV et capturer la réunion, la feuille de présence, l’agenda officiel de la fiche Ordre du jour, les décisions, résultats agrégés persistants, actions liées (avec leurs UUID), notes et identités connues. Enregistrer la capture versionnée et l’instant de soumission. La resoumission remplace la capture non signée. Pour `TO_SIGN`, `SIGNED` et `ARCHIVED`, rendre la capture, y compris pour l’impression navigateur. Les résultats n’incluent aucun bulletin nominatif.
- Pour signer, relire l’état et la version attendue, conserver la capture, écrire le signataire, son nom et l’instant de signature, passer le PV à `SIGNED` et la réunion à `MINUTES_SIGNED` dans la même transaction. Partager le verrou et la vérification des identifiants avec Actions. Confirmer le traitement d’une action déjà supprimée entre soumission et signature. L’architecture propose de demander une resoumission dans ce cas.
- Journaliser les commandes sensibles avec l’audit du même commit. Émettre `PV_SIGNATURE` à la soumission, `PV_CORRECTION` au retour, `PV_SIGNE` aux secrétaires et `PV_ARCHIVES` aux archivistes à la signature, en utilisant les occurrences et destinataires actifs du module Notifications.
- Pour la recherche, appliquer les prédicats de lecture avant extraits, recherche, comptage et pagination. Partir des enregistrements archivés et utiliser les projections autorisées. Une normalisation en TypeScript sur le volume V1 est possible si le résultat conserve un total exact. Les protections historiques SQL s’appliquent au commit.

## Recette à livrer

- Tester les cinq rôles, l’unicité par réunion, les états de réunion, la soumission sans résumé ou sans présence, le retour, la resoumission et une signature avec version périmée. En concurrence, une seule signature réussit et les deux états PV/réunion concordent.
- Vérifier la stabilité de l’aperçu, de l’impression et de la recherche après évolution des actions ou de l’annuaire. Couvrir le PV du seed, le respect de la confidentialité des votes et la conservation des actions capturées.
- Tester les trois commandes d’archivage et leurs refus, la visibilité d’origine, la recherche insensible à la casse, aux accents et à la ponctuation, le filtre PV et la pagination sur les trois sources.
- Exécuter `pnpm test:backend` sur la base isolée et livrer droits, DTO, exemples et codes confirmés. [Base de test](../../database/TESTS_BDD.md)

[Réunions](../SPEC_BACKEND_REUNIONS.md) · [Ordre du jour](../SPEC_BACKEND_ORDRE_DU_JOUR.md) · [Scrutins](../sprint01/SPEC_BACKEND_SCRUTINS.md) · [Documents](../sprint01/SPEC_BACKEND_DOCUMENTS.md) · [MET-23 à MET-25](../../database/REGLES_INTEGRITE.md#45-documents-fichiers-pv-et-archives)
