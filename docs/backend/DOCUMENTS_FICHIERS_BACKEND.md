# Backend Documents et fichiers

La bibliothèque gère les brouillons, la validation, les versions et leur visibilité. Les pièces d’agenda utilisent le même stockage privé avec les droits de la proposition. Le type documentaire `MINUTES` appartient à la bibliothèque. Le cycle de signature des PV métier relève de `MeetingMinutes` au Sprint 03.

## Routes, droits et réponses

Une session active est requise. Chaque mutation exige un en-tête `Origin` égal à `APP_ORIGIN`. Les réponses JSON utilisent l’enveloppe `{"data":…}`.

| Route                                            | Entrée                                  | Succès                                                                                  | Autorisation                                                                                                   |
| ------------------------------------------------ | --------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/documents`                          | Filtres et pagination                   | `200` avec `data` et `page`                                                             | Matrice documentaire et périmètre de réunion                                                                   |
| `GET /api/v1/documents/{id}`                     | UUID                                    | `200` avec le document et ses versions                                                  | Même matrice                                                                                                   |
| `POST /api/v1/documents`                         | JSON ou multipart avec première version | `201` avec le brouillon, et `versions: [version]` lors d’une création multipart lisible | Secrétaire                                                                                                     |
| `PATCH /api/v1/documents/{id}`                   | JSON avec au moins un champ modifiable  | `200` avec le document                                                                  | Secrétaire, document non archivé                                                                               |
| `POST /api/v1/documents/{id}/versions`           | Multipart `file`, `note` facultative    | `201` avec la version et son fichier                                                    | Secrétaire, document non archivé                                                                               |
| `POST /api/v1/documents/{id}/approve`            | Corps absent                            | `200` avec le document `APPROVED`                                                       | Secrétaire, document `DRAFT`                                                                                   |
| `POST /api/v1/agenda-proposals/{id}/attachments` | Multipart `file`                        | `201` avec les métadonnées de la pièce                                                  | Auteur lié au compte avec `agenda.propose`, réunion accessible `PLANNED`, proposition `PROPOSED` ou `REJECTED` |
| `GET /api/v1/files/{id}/content`                 | UUID du fichier                         | `200` avec le flux binaire                                                              | Droit de lire le document ou la proposition parente                                                            |

| Visibilité   | ADMIN | PRESIDENT | SECRETARY | MEMBER | ARCHIVIST |
| ------------ | ----- | --------- | --------- | ------ | --------- |
| `COMMITTEE`  | Oui   | Oui       | Oui       | Oui    | Oui       |
| `PRESIDENCY` | Oui   | Oui       | Oui       |        | Oui       |
| `ARCHIVES`   | Oui   | Oui       |           |        | Oui       |

Un document lié hérite aussi du périmètre de sa réunion. Le président et la secrétaire accèdent à toutes les réunions. Les autres comptes accèdent aux réunions dont ils sont participants, et l’archiviste accède aussi aux réunions clôturées ou au PV signé. Pour une pièce d’agenda, l’admin et l’archiviste ne voient que les propositions approuvées parmi les réunions accessibles. Les autres rôles avec `agenda.readProposals` voient aussi les propositions non approuvées dans les réunions accessibles.

La secrétaire peut appliquer la visibilité `ARCHIVES` et poursuivre les commandes de gestion sur ces documents tant qu’ils sont modifiables. Chaque succès alors hors de son périmètre de lecture retourne uniquement `{"data":{"id":"…"}}`, avec l’UUID du document ou, sur la route d’ajout de version, de la version créée. Les lectures directes restent soumises à la matrice. Le statut `ARCHIVED` rend le document immuable, quelle que soit sa visibilité. L’archivage relève du Sprint 03. La suppression ordinaire des documents est interdite. Le retrait d’une pièce d’agenda reste soumis à l’arbitrage de conservation de la fiche Ordre du jour.

## Payloads et données

Création JSON sans version

```json
{
  "title": "Note de séance",
  "type": "REPORT",
  "visibility": "COMMITTEE"
}
```

Le titre est obligatoire, nettoyé de ses espaces en bordure et limité à 150 caractères. La description est facultative et limitée à 10 000 caractères. Les valeurs par défaut sont `REPORT`, `COMMITTEE`, une description vide et l’absence de réunion. Pour rattacher le document, fournir `meetingId` sous forme d’UUID. À l’édition JSON, `"meetingId": null` retire le rattachement. Les autres champs autorisés à l’édition sont `title`, `description`, `type` et `visibility`.

La référence est attribuée par le serveur sous la forme `DOC-AAAA-NNN`, avec l’année civile à Alger et une séquence annuelle d’au moins trois chiffres. Le DTO du document contient `id`, `reference`, `title`, `description`, `type`, `visibility`, `status`, `meetingId`, `updatedAt` et `archivedAt`. Les types sont `AGENDA`, `MINUTES`, `REPORT`, `INVITATION` et `OTHER`. Les états sont `DRAFT`, `APPROVED` et `ARCHIVED`.

Le détail inclut `versions` par numéro décroissant. Chaque version contient `id`, `number`, `filename`, `note`, `versionDate` (jour civil `YYYY-MM-DD`), `authorName`, `isHistorical` et `file`. Les métadonnées du fichier sont `id`, `originalName`, `sizeBytes`, `mimeType` et `uploadedAt`. Les dates inconnues et les auteurs historiques inconnus restent à `null`. Une version historique sans binaire renvoie `file: null`. L’interface peut alors afficher l’indisponibilité sans construire de lien de téléchargement. Les instants connus utilisent ISO 8601 UTC.

La liste accepte `type`, `status`, `meetingId`, `q`, `page` (1 par défaut) et `pageSize` (25 par défaut, maximum 100). La recherche `q` porte sur la référence, le titre et la description, sans distinction de casse. Les droits et les filtres s’appliquent avant le total et la pagination. Le tri utilise `updatedAt` décroissant, les dates inconnues en dernier, puis l’UUID croissant. L’enveloppe de pagination est `{"data":[],"page":{"number":1,"size":25,"total":0}}`.

### Multipart et téléchargement

Pour une création multipart, envoyer les champs texte `title`, `description`, `type`, `visibility`, `meetingId` selon les mêmes règles qu’en JSON. Omettre `meetingId` pour un document sans réunion. Envoyer un seul champ fichier `file`. `note` est un texte facultatif de 5 000 caractères maximum pour la première version et pour les versions suivantes. Le dépôt de pièce d’agenda accepte uniquement `file`. Les champs supplémentaires et les répétitions sont invalides.

Exemples `curl` à exécuter avec une session valide

```sh
curl -b session.cookies -H 'Origin: http://localhost:3000' \
  -F 'title=Note de séance' -F 'type=REPORT' -F 'visibility=COMMITTEE' \
  -F 'note=Première version' -F 'file=@note.pdf;type=application/pdf' \
  http://localhost:3000/api/v1/documents

curl -b session.cookies -H 'Origin: http://localhost:3000' \
  -F 'note=Version corrigée' -F 'file=@note.txt;type=text/plain' \
  http://localhost:3000/api/v1/documents/UUID_DOCUMENT/versions

curl -b session.cookies -H 'Origin: http://localhost:3000' \
  -F 'file=@annexe.png;type=image/png' \
  http://localhost:3000/api/v1/agenda-proposals/UUID_PROPOSITION/attachments

curl -b session.cookies --output note.pdf \
  http://localhost:3000/api/v1/files/UUID_FICHIER/content
```

La bibliothèque suit les formats du formulaire et des pièces d’agenda. Sont acceptés PDF, DOC Word binaire, DOCX Word Open XML, PNG, JPG/JPEG et TXT UTF-8. Le serveur recoupe extension, MIME déclaré et contrôles de structure adaptés au format, puis conserve le MIME reconnu. Un MIME absent ou générique `application/octet-stream` est accepté si le contenu et l’extension concordent. Pour DOCX, les deux parties XML inspectées sont décompressées avec une limite de 10 Mio chacune. L’agenda limite une proposition à cinq pièces. Chaque fichier est limité à 10 Mio réels et l’enveloppe multipart à 10 Mio plus 128 Kio.

Le téléchargement renvoie `Content-Disposition: attachment` avec le nom encodé, `Content-Type`, `Content-Length`, `Cache-Control: private, no-store` et `X-Content-Type-Options: nosniff`. L’UUID public du fichier, sa clé privée et son checksum sont distincts. Les deux derniers restent internes.

## Erreurs

Les erreurs utilisent `{"error":{"code":"…","message":"…","requestId":"…"}}`.

| HTTP  | Code                                       | Cas                                                                         |
| ----- | ------------------------------------------ | --------------------------------------------------------------------------- |
| `400` | `VALIDATION_ERROR`, `MALFORMED_JSON`       | UUID, filtre, corps ou nom invalide, fichier vide ou manquant, champ répété |
| `401` | `UNAUTHENTICATED`                          | Session absente ou invalide                                                 |
| `403` | `FORBIDDEN`, `ORIGIN_FORBIDDEN`            | Rôle, auteur ou origine interdits                                           |
| `404` | `NOT_FOUND`                                | Objet absent ou hors périmètre, y compris lors d’un accès direct au fichier |
| `409` | `DOCUMENT_STATE_CONFLICT`                  | Document archivé ou validation répétée                                      |
| `409` | `AGENDA_ATTACHMENT_LIMIT`                  | Quota de cinq pièces atteint                                                |
| `409` | `AGENDA_LOCKED`, `AGENDA_ALREADY_REVIEWED` | Réunion non planifiée ou proposition déjà approuvée                         |
| `413` | `PAYLOAD_TOO_LARGE`                        | Fichier ou corps au-dessus de sa limite                                     |
| `415` | `UNSUPPORTED_MEDIA_TYPE`                   | Type de corps, extension, MIME ou contenu incompatible                      |
| `503` | `FILE_STORAGE_UNAVAILABLE`                 | Échec de stockage ou binaire référencé absent ou inaccessible               |

## Exploitation et recette

En développement, le stockage utilise `.private-files` par défaut. L’image Docker prépare `/app/.private-files` pour le compte `nextjs` (UID et GID `1001`). Le Compose du dépôt fournit PostgreSQL. Le volume de fichiers relève du déploiement de l’application web.

Sur Render, attacher un disque persistant au service web payant et monter le disque sur `/app/.private-files`. Si le service dispose déjà d’un disque de fichiers, conserver son point de montage. Dans **Environment**, régler `FILE_STORAGE_DIR` sur le chemin absolu du montage. Le dossier doit être en dehors de `public/` et accessible en lecture et en écriture au compte `nextjs`. Sauvegarder les fichiers existants avant de modifier un montage. [Disques persistants sur Render](https://render.com/docs/disks)

Après le déploiement, téléverser un document de test depuis « Documents et PV », puis télécharger la version déposée. En cas de `503 FILE_STORAGE_UNAVAILABLE`, consulter l’événement serveur `file_storage_failure`. Le champ `operation` indique l’étape et `code` donne le code système lorsqu’il est disponible, par exemple `EACCES` pour les droits ou `ENOSPC` pour l’espace disque.

L’application écrit et synchronise un fichier temporaire sur le volume, puis prend le verrou transactionnel du comité pour revalider l’acteur, l’état, le parent et le quota. Elle renomme le fichier temporaire sur le même volume et enregistre la version, son fichier et les événements d’audit au même commit. En cas de rollback ou de commit incertain, elle vérifie sous verrou l’absence de référence en PostgreSQL avant de supprimer le binaire. En cas de doute persistant, elle conserve le fichier et journalise le nettoyage différé.

Pour une sauvegarde cohérente, suspendre les dépôts le temps de prendre les sauvegardes PostgreSQL et du volume. Restaurer les deux depuis le même point. Pour nettoyer les orphelins, suspendre les dépôts, effectuer une sauvegarde, comparer les fichiers du volume aux `storage_key` de `stored_files` et appliquer un délai de grâce avant suppression des seuls fichiers sans référence et des temporaires anciens. Traiter les clés référencées sans binaire comme un incident de stockage.

Exécuter `pnpm test:backend` avec la [base de test isolée](../database/TESTS_BDD.md). Les tests du module vérifient les accès HTTP, les téléchargements réels, la concurrence, le quota, la validation du contenu et la compensation après un échec de commit SQL. [Tests du module](../../backend/tests/documents.test.ts)
