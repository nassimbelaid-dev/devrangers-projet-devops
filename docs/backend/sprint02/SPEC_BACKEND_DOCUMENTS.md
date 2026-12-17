# Sprint 02 · Backend des documents et des fichiers

**Responsable proposé** — Personne 2, avec Actions et Kanban. Livrer la bibliothèque, les versions et le téléchargement privé. Réutiliser le stockage pour les pièces du module Ordre du jour.

## Règles métier et accès

- Seule la secrétaire (`documents.manage`) crée des documents `DRAFT`, modifie les non archivés, dépose des versions, fixe leur visibilité et valide un document (`DRAFT` → `APPROVED`). La création sans version est permise. Toute nouvelle version a un fichier durable, un auteur authentifié et un numéro positif unique par document.
- Un document peut être rattaché à une réunion. Les fichiers de bibliothèque appartiennent à une version. Les pièces d’agenda appartiennent à la proposition. `DocumentType.MINUTES` désigne une catégorie documentaire distincte de `MeetingMinutes`. Le document archivé est immuable et la suppression ordinaire est interdite pour tous. La commande d’archivage relève du Sprint 03.

| Visibilité   | Rôles autorisés en lecture, sous réserve du périmètre d’objet |
| ------------ | ------------------------------------------------------------- |
| `COMMITTEE`  | `ADMIN`, `PRESIDENT`, `SECRETARY`, `MEMBER`, `ARCHIVIST`      |
| `PRESIDENCY` | `ADMIN`, `PRESIDENT`, `SECRETARY`, `ARCHIVIST`                |
| `ARCHIVES`   | `ADMIN`, `PRESIDENT`, `ARCHIVIST`                             |

Appliquer cette matrice à la liste, au détail, aux versions, au téléchargement, à la recherche et aux archives. Valider séparément les droits d’écriture de la secrétaire et la projection de la réponse, par exemple si une mutation applique la visibilité `ARCHIVES`. Les pièces d’agenda reprennent la lecture du parent dans une réunion accessible et les conditions d’édition de la fiche Ordre du jour. Confirmer ce périmètre avant tout élargissement.

## Routes et données

| Méthode et route                                 | Entrée                                                                                                                                                 | Résultat                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `GET /api/v1/documents`                          | Filtres proposés `type`, `status`, `meetingId`, `q`, `page`, `pageSize`                                                                                | `200`, documents accessibles et pagination.                                                    |
| `GET /api/v1/documents/{id}`                     | UUID du document                                                                                                                                       | `200`, détail avec versions autorisées.                                                        |
| `POST /api/v1/documents`                         | JSON sans fichier, ou multipart avec métadonnées et première version. Champs métier proposés `title`, `description`, `type`, `visibility`, `meetingId` | `201`, création et première version éventuelle.                                                |
| `PATCH /api/v1/documents/{id}`                   | Modification non vide du titre, de la description, du type, de la visibilité ou du rattachement à la réunion                                           | `200`, mise à jour autorisée.                                                                  |
| `POST /api/v1/documents/{id}/versions`           | Multipart, `file` obligatoire et `note` facultative                                                                                                    | `201`, version créée.                                                                          |
| `POST /api/v1/documents/{id}/approve`            | Sans corps                                                                                                                                             | `200`, validation.                                                                             |
| `POST /api/v1/agenda-proposals/{id}/attachments` | Multipart, `file` obligatoire par dépôt proposé                                                                                                        | `201`, métadonnées de la pièce autorisée.                                                      |
| `GET /api/v1/files/{id}/content`                 | UUID du fichier                                                                                                                                        | `200`, flux privé avec `Content-Disposition: attachment` et `X-Content-Type-Options: nosniff`. |

- Le DTO document proposé contient `id`, `reference`, `title`, `description`, `type` (`AGENDA`, `MINUTES`, `REPORT`, `INVITATION`, `OTHER`), `visibility`, `status`, `meetingId`, `updatedAt`, `archivedAt`. Le détail ajoute les versions triées par `number` décroissant avec `id`, `number`, `filename`, `note`, `versionDate`, `authorName`, `isHistorical` et les métadonnées autorisées du fichier (`id`, `originalName`, `sizeBytes`, `mimeType`, `uploadedAt`) ou `file: null`. Les versions historiques sans binaire affichent une indisponibilité, avec les valeurs historiques connues uniquement.
- Exemple `POST /api/v1/documents` avec `{"title":"Note de séance","type":"REPORT","visibility":"COMMITTEE"}`. La réponse `201` contient le DTO `DRAFT` sous `data`, sans version. Confirmer le format de référence, l’attribution et les champs exacts du multipart, ainsi que la forme minimale de la réponse si la mutation retire la visibilité au secrétaire.
- Employer l’enveloppe commune et la pagination proposée des autres modules (`pageSize` par défaut 25, max 100), après droits, avec `updatedAt` décroissant puis UUID. Rejeter entrées invalides avec `400`, session invalide `401`, opération interdite `403`, ressource absente/hors périmètre `404`, taille excessive `413`, type ou contenu non pris en charge `415`. Proposer `409 DOCUMENT_STATE_CONFLICT` et `409 AGENDA_ATTACHMENT_LIMIT`. Distinguer une version historique sans binaire d’une panne de stockage d’un fichier référencé (proposer `503 FILE_STORAGE_UNAVAILABLE`).

## Implémentation backend

- Créer les modules `documents` et `files` et des handlers Node sous `src/app/api/v1/`. Réutiliser les contrôles de session, origine et erreurs du handler commun pour JSON, multipart et flux. Le handler actuel lit du JSON et enveloppe `data`. Prévoir la prise en charge explicite du multipart borné et de la réponse `Response` de téléchargement avec les mêmes contrôles. Utiliser `Cache-Control: private, no-store`.
- Réutiliser `Document`, `DocumentVersion`, `StoredFile` et `AgendaProposal`. Vérifier taille réelle (10 Mio par fichier), forme du fichier, MIME et contenu. Pour l’agenda, appliquer cinq pièces maximum et les formats PDF, DOC, DOCX, PNG, JPG et TXT de la fiche existante. Confirmer la politique de formats pour la bibliothèque. Valider les noms affichés et générer une clé opaque côté serveur. Garder le volume persistant hors `public/` et les clés privées hors DTO.
- Écrire le temporaire sur le volume hors transaction puis revalider acteur, parent, état et quota dans `runInCommitteeTransaction`. Allouer le numéro de version sous verrou, promouvoir sur le même volume par renommage et écrire les liens et l’audit au même commit SQL. Préserver la clé durant un retry. Après rollback certain, retirer seulement un fichier non référencé. En cas de commit ambigu, relire la base avant nettoyage et différer en cas de doute. Sauvegarder le volume avec PostgreSQL et nettoyer les orphelins en maintenance selon l’architecture.
- Contrôler l’accès au parent avant de lire le binaire. Maintenir l’exclusivité des parents `StoredFile`. Le retrait d’une pièce dépend de l’arbitrage de conservation de la fiche Ordre du jour. Si retenu, traiter la référence en base avant nettoyage physique et conserver l’audit.

## Recette à livrer

- Tester les droits d’écriture, la matrice de visibilité sur liste, détail et accès direct, une mutation appliquant `ARCHIVES`, une version historique et un binaire réel indisponible.
- Tester création sans fichier et dépôt réel, taille, formats et contenu, quota de pièces, nom de fichier impropre, refus après démarrage de la réunion et deux dépôts simultanés. Simuler un échec de commit ou de stockage et vérifier l’intégrité des métadonnées et versions.
- Exécuter `pnpm test:backend` sur la base isolée. Livrer exemples JSON/multipart, DTO, droits et codes d’erreur confirmés. [Base de test](../../database/TESTS_BDD.md)

[Contrat HTTP et exploitation](../DOCUMENTS_FICHIERS_BACKEND.md) · [Ordre du jour](../SPEC_BACKEND_ORDRE_DU_JOUR.md) · [PV et archives](../sprint03/SPEC_BACKEND_PV_ARCHIVES.md) · [Stockage privé V1](../../ARCHITECTURE_BACKEND.md#51-stockage-privé-simple-et-fiable) · [MET-20 à MET-22](../../database/REGLES_INTEGRITE.md#45-documents-fichiers-pv-et-archives) · [Seed](../../database/SEED.md)
