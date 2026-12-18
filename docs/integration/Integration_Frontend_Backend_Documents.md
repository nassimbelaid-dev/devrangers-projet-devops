# Intégration frontend-backend des documents et fichiers

## État de la bibliothèque

Au début de cette intervention, la bibliothèque, les formulaires, les versions et l’archivage simulé utilisaient encore le store de démonstration. Aucun client API Documents n’était présent. Le backend persistait déjà les documents et les versions dans PostgreSQL et conservait les binaires dans un volume privé. Le dépôt et le téléchargement des pièces d’agenda avaient également un contrat backend.

La comparaison avec la référence statique `bcb8ac9` confirme la disposition d’origine des onglets **Bibliothèque**, **Procès-verbaux** et **Archives**, des trois indicateurs, des filtres, du tableau, de la fiche et des formulaires. La liaison conserve leurs composants et leurs styles. Les changements visibles correspondent aux états de chargement, aux erreurs, à la pagination et aux commandes réellement disponibles. Les versions importées sans binaire restent visibles avec une indication d’indisponibilité.

La bibliothèque consulte les données réelles. La création, l’édition des métadonnées, le rattachement ou le retrait d’une réunion, la validation et le dépôt de versions passent par le backend. Une création sans fichier crée un brouillon sans version. Avec un fichier, l’envoi multipart crée le brouillon et sa première version en une seule requête. Après enregistrement, la liste, les compteurs et le détail concernés sont rafraîchis. La recherche du tableau comprend la référence, le titre, la description et le titre de la réunion, avec le périmètre documentaire appliqué à chaque requête.

La page Archives lit les documents `ARCHIVED` et les décisions archivées depuis leurs API. **Visibilité Archives** règle qui peut lire un document. Le **statut Archivé** fige le document. Le backend de ce sprint ne fournit ni commande d’archivage ordinaire ni suppression documentaire. La commande fictive d’archivage a été retirée. Les PV métier, leur édition et leur signature restent dans le prototype identifié. `MINUTES` dans la bibliothèque désigne un type de document et n’équivaut pas au cycle de signature d’un PV métier.

## Contrats et permissions appliqués

| Endpoint sous `/api/v1` | Usage dans l’application |
|---|---|
| `GET /documents` | Liste filtrée et paginée, compteurs, lecture des archives. `excludeArchived=true` réserve les documents actifs à la bibliothèque. La projection `latestVersion` préserve la colonne Version sans appel par ligne. |
| `GET /documents/{id}` | Fiche avec historique décroissant et métadonnées de fichier. |
| `POST /documents` | Brouillon JSON ou création multipart avec première version et note facultative. |
| `PATCH /documents/{id}` | Mise à jour des métadonnées et du rattachement. |
| `POST /documents/{id}/versions` | Dépôt d’une version multipart et de sa note. |
| `POST /documents/{id}/approve` | Validation d’un brouillon. |
| `POST /agenda-proposals/{id}/attachments` | Dépôt dans le détail d’une proposition par son auteur habilité, en réunion planifiée, pour une proposition proposée ou rejetée, dans la limite de cinq. |
| `GET /files/{id}/content` | Téléchargement des versions et des pièces d’agenda sous session. Erreur affichée si le binaire n’est pas accessible. |

Les DTO sont dérivés du backend dans `src/lib/api/documents.ts` et `src/lib/api/files.ts`. Le client commun transmet la session et les erreurs JSON. Le navigateur fixe la frontière multipart. Le serveur conserve l’autorité sur la visibilité, les références, les formats, la taille maximale de 10 Mio et la numérotation. Le téléchargement utilise l’UUID public et applique les droits du parent. Le client ne reçoit ni la clé du volume ni le checksum.

| Visibilité | Rôles autorisés en lecture, sous réserve du périmètre de réunion |
|---|---|
| Comité | `ADMIN`, `PRESIDENT`, `SECRETARY`, `ARCHIVIST`, `MEMBER` |
| Présidence | `ADMIN`, `PRESIDENT`, `SECRETARY`, `ARCHIVIST` |
| Archives | `ADMIN`, `PRESIDENT`, `ARCHIVIST` |

Le rôle `SECRETARY` dispose de `documents.manage`. Lui seul crée, modifie, versionne et valide selon l’état du document. Le serveur accepte une mutation autorisée sur un document sous visibilité Archives et limite la réponse à son UUID si le secrétaire ne peut pas le lire. L’interface confirme la mutation puis retire le document de la liste. Les mutations suivantes hors de son périmètre de lecture restent possibles par API avec l’UUID connu, avec les mêmes contrôles backend. La bibliothèque n’affiche pas de formulaire d’édition pour une fiche que le secrétaire n’est plus autorisé à consulter.

Les réponses applicables sont 400 pour validation, 401 pour session invalide, 403 pour rôle ou origine, 404 pour absence de lecture ou de fichier, 409 pour état ou quota, 413 pour taille, 415 pour contenu non accepté et 503 pour volume indisponible. Le service coordonne le volume et PostgreSQL et vérifie, après un échec de commit, si le binaire doit être compensé. Les clés étrangères et le stockage privé existants suffisent, sans migration supplémentaire.

Le test HTTP en navigateur a révélé que Next.js représente parfois un POST sans payload par un flux vide. La route de validation testait l’existence du flux et refusait alors la requête. Elle vérifie désormais la présence d’octets et refuse toujours un corps non vide, avec les mêmes contrôles d’origine, de session et de rôle.

## Nettoyage des simulations

| Périmètre | Modification |
|---|---|
| Documents de bibliothèque | Retrait de la génération `DOC-2026-*`, du dépôt et du téléchargement de fichiers conservés uniquement dans le navigateur, de la validation et de l’archivage locaux et du compteur fictif. Les formulaires et la fiche utilisent les DTO réels. |
| Stockage local | Le champ historique `documents` est retiré de `comite-scientifique:demo-data:v1` lors de la lecture. Les documents ne sont plus chargés ni écrits dans ce store dans le navigateur. Les autres entrées du store ne sont pas effacées. |
| Tableau de bord | Le compteur de mandats utilise `GET /members?status=active`. Les indicateurs et l’activité personnelle utilisent les avis réels de Réunions, Agenda et Décisions. L’indicateur est libellé **Avis personnels**, puisque ces endpoints ne fournissent pas l’état de lecture. La date de démonstration codée en dur a été retirée. |
| Votes et pièces jointes | Le vote propre dans la fiche historique utilise l’UUID réel du membre de session. Les pièces d’agenda utilisent le dépôt privé et le téléchargement autorisés. |
| Utilitaires | `makeId`, `initials`, `DEMO_REFERENCE_DATE` et la projection fictive du tableau de bord retirés après vérification des appels. |

Aucun fichier de fixtures n’a été supprimé. Les fixtures encore utilisées par `prisma/seed/data.ts`, les tests et la résolution des liens historiques sont conservées. `demo-store`, `demo-business`, `demo-visibility`, `demo-accounts` et `demo-audit` servent encore au prototype des PV métier, aux rappels et indicateurs de notification locaux, à l’audit du prototype ou à leurs tests. Ils ne fournissent plus les documents de la bibliothèque ni les indicateurs du tableau de bord. Le centre de notifications et le menu global conservent leurs fonctions locales en attendant un contrat de lecture, d’archivage et de marquage global. Les avis backend déjà exposés restent consultables. Aucun stockage de préférences graphiques n’a été modifié.

Le schéma conserve `ADMIN`, `PRESIDENT`, `SECRETARY`, `ARCHIVIST` et `MEMBER`. Le seed contient sept comptes pour ces cinq rôles, dont trois comptes `MEMBER`. La suppléance est une qualité de mandat. La correspondance entre identifiants historiques et UUID reste limitée au prototype, au seed et aux liens historiques connus. Les comptes et permissions des écrans connectés proviennent de la session PostgreSQL.

## Guide et contrôles

En développement, démarrer PostgreSQL et l’application avec `docker compose up -d --wait db` puis `pnpm dev`, après configuration de `.env` selon `.env.example` et installation des dépendances. `APP_ORIGIN` doit correspondre à l’origine de l’application. `FILE_STORAGE_DIR` désigne un dossier privé accessible en écriture, hors de `public/`. En conteneur, monter un volume persistant dédié au serveur web. Pour un environnement neuf, suivre les [instructions PostgreSQL](../database/GUIDE_BDD.md) et le [guide du seed](../database/SEED.md). Aucune remise à zéro de la base courante n’est requise.

Pour la recette automatisée, configurer la [base de test isolée](../database/TESTS_BDD.md) puis appeler le fichier `backend/tests/documents.test.ts` sous Node avec `tsx` et un environnement `npm_execpath` fourni par pnpm. Le fichier crée une base de test locale au nom unique, y déploie les migrations et le seed, puis ouvre un répertoire de stockage temporaire. Le scénario Chromium `qa/e2e/documents.spec.ts` doit pointer sur une instance de recette et utiliser les comptes de son seed. Les contrôles du client seuls se lancent avec `node --import tsx qa/documents-api.test.ts`.

| Vérification exécutée | Résultat |
|---|---|
| `backend/tests/documents.test.ts` sur PostgreSQL isolé avec un volume temporaire | 9 réussis. Métadonnées et octets réels, visibilité, autorisations, filtres, versions concurrentes, quota d’agenda et compensation d’erreur. Le cas de validation avec un flux vide est testé ainsi que le refus d’un flux non vide. |
| `qa/documents-api.test.ts` et `qa/decisions-api.test.ts` sous Node avec transpilation TypeScript | 4 réussis. Encodage multipart, en-têtes et session, binaire et 503, contrats Décisions/Scrutins préservés. |
| Playwright Chromium bureau, `documents.spec.ts` sur base et volume isolés | 1 réussi. Création multipart, lecture et téléchargement avec comparaison d’octets, modification, deuxième version, validation et persistance après rechargement. Un premier essai a saturé le disque. L’essai suivant a identifié le traitement incorrect du flux vide. La reprise après correction a réussi. |
| `pnpm exec tsc --noEmit --incremental false` et `git diff --check` | Réussis. |
| Comparaison avec `bcb8ac9` | Six classes de structure vérifiées dans les deux versions. La comparaison visuelle exhaustive des écrans et des tailles reste dans la recette manuelle. |

## Checklist manuelle depuis le navigateur

Utiliser une base de recette et des sessions séparées. Les comptes de test et leurs rôles figurent dans [SEED.md](../database/SEED.md). Préparer un fichier `recette.txt` UTF-8 contenant `Version 1 recette`, un fichier `version-2.txt` contenant `Version 2 recette` et une réunion réelle à laquelle le compte membre est invité et Yanis ne l’est pas. Les documents déposés sont conservés dans la base de recette, car la suppression ordinaire n’est pas disponible.

- [ ] **DOC-01 — Fidélité visuelle.** Secrétaire. Ouvrir **Documents et procès-verbaux** en bureau puis en écran étroit. Comparer à la version statique validée `bcb8ac9`. Vérifier les trois onglets, les trois compteurs, les colonnes, la fiche et la disposition des formulaires. Vérifier aussi les libellés en anglais et en arabe.
- [ ] **DOC-02 — Création JSON.** Secrétaire. Créer `QA Brouillon`, type **Rapport**, accès **Comité**, sans fichier ni réunion. Vérifier la référence serveur, l’état **Brouillon**, l’historique vide et la ligne ajoutée. Recharger la page et retrouver le document.
- [ ] **DOC-03 — Création multipart.** Secrétaire. Créer `QA Fichier`, choisir la réunion de recette, ajouter `recette.txt` et la note `Premier dépôt`. Ouvrir la fiche. Vérifier la version 1, son nom et sa note. Télécharger le fichier, comparer les octets au fichier original, puis recommencer après rechargement.
- [ ] **DOC-04 — Métadonnées et versions.** Secrétaire. Modifier la description en `Compte rendu de recette`, retirer puis rétablir le rattachement. Ajouter `version-2.txt` avec la note `Correction`. Vérifier la ligne `v2`, l’ordre 2 puis 1 et les deux fichiers téléchargeables. Contrôler sur la base de recette les lignes `documents`, `document_versions` et `stored_files` liées au même document, ainsi que la présence du binaire dans le volume privé.
- [ ] **DOC-05 — Validation et immuabilité.** Secrétaire. Valider `QA Fichier`, puis rouvrir sa fiche. Le statut est **Validé** et la commande de validation disparaît. Consulter un document archivé du seed avec un rôle autorisé. Les boutons de modification, de validation et de dépôt n’y figurent pas. Aucune commande de suppression ou d’archivage ordinaire n’est proposée.
- [ ] **DOC-06 — Visibilité combinée avec la réunion.** Pour `QA Fichier` rattaché à la réunion, comparer les lectures avec le président, le secrétaire, le membre invité et Yanis non invité. Le non-invité reçoit un 404 sur le détail et le téléchargement direct. Modifier la visibilité à **Présidence** et refaire le contrôle avec le membre. Passer ensuite à **Archives**. La mutation est confirmée au secrétaire, la ligne disparaît de sa bibliothèque et un rôle autorisé peut relire le document. Le statut reste celui de la dernière opération documentaire.
- [ ] **DOC-07 — Formats et volume privé.** Secrétaire. Tenter un fichier vide, une extension admise avec un contenu incompatible et un fichier supérieur à 10 Mio. Vérifier les erreurs et l’absence de version supplémentaire. En recette uniquement, télécharger un historique sans binaire, puis un fichier réellement référencé dont le volume a été rendu momentanément indisponible. Le premier n’a pas de bouton actif. Le deuxième rend une erreur 503, sans remplacer le fichier par un contenu fictif.
- [ ] **DOC-08 — Recherche et archives.** Utiliser les filtres type et statut, la référence, le titre de la réunion et la pagination si le jeu de test dépasse 25 lignes. L’onglet **Archives** affiche les documents archivés et décisions autorisés, avec les filtres de réunion, date et type. Vérifier l’indicateur distinct pour un PV simulé.
- [ ] **DOC-09 — Pièces de proposition.** Comme auteur lié à une réunion planifiée, déposer puis télécharger `recette.txt` depuis le détail d’une proposition en attente ou rejetée. Vérifier le refus d’un autre membre, après approbation de la proposition, après démarrage de la séance et à partir de la sixième pièce. Tester aussi une consultation autorisée sans commande de dépôt.
- [ ] **DOC-10 — Session et double soumission.** Se déconnecter puis ouvrir l’URL du détail ou du fichier dans un autre navigateur. La session est exigée. Avec le secrétaire, appuyer deux fois rapidement sur l’envoi d’une version. Une seule demande part du formulaire.
- [ ] **DOC-11 — Non-régression et nettoyage.** Après l’accès à la bibliothèque, inspecter `comite-scientifique:demo-data:v1` dans le stockage navigateur. Le champ `documents` a disparu et une actualisation relit les documents depuis le serveur. Vérifier que les PV de démonstration et les préférences d’affichage restent disponibles. Ouvrir le tableau de bord et comparer les mandats et les avis avec les modules intégrés. Vérifier que le suppléant conserve un compte `MEMBER`.

Références [livrable Documents et fichiers](../backend/DOCUMENTS_FICHIERS_BACKEND.md), [spécification Documents](../backend/sprint02/SPEC_BACKEND_DOCUMENTS.md), [matrice des permissions](../ROLES_ET_PERMISSIONS.md), [intégrité](../database/REGLES_INTEGRITE.md) et [protections SQL](../database/PROTECTIONS_SQL.md).
