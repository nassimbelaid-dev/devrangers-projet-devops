# Intégration frontend-backend du comité scientifique

## A. Analyse initiale

L’écran **Membres et mandats** lisait et modifiait un annuaire fictif dans le navigateur. Chaque fiche portait une seule période et l’écran des sièges simulait la présence. L’intégration de l’authentification avait déjà livré un client HTTP de même origine, des sessions PostgreSQL, un cookie HttpOnly et les capacités du compte connecté.

Le backend permet la consultation de l’annuaire, de l’historique et de l’occupation à une date civile ainsi que les écritures administrateur. Il utilise des UUID. La recherche porte sur le nom complet et l’e-mail. La fonction de mandat est distincte du rôle du compte. Le premier mandat est obligatoire à la création du membre. Titulaire et suppléant se rattachent au même siège par deux mandats dont les périodes coïncident. [Livrable backend](../backend/COMMITTEE_BACKEND.md) · [Intégration de l’authentification](Integration_Frontend_Backend_Authentification.md) · [Rôles et permissions](../ROLES_ET_PERMISSIONS.md) · [Contraintes de données](../database/REGLES_INTEGRITE.md)

| Méthode | Route sous `/api/v1`     | Usage                                                                                                      |
| ------- | ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| GET     | `/members`               | Recherche `q`, filtres `function`, `kind`, `seatId`, `status` et pagination `page`, `pageSize`.            |
| POST    | `/members`               | Création atomique du membre et du premier mandat.                                                          |
| GET     | `/members/{id}`          | Coordonnées, compte lié, mandat courant et historique complet.                                             |
| PATCH   | `/members/{id}`          | Édition des coordonnées d’annuaire.                                                                        |
| DELETE  | `/members/{id}`          | Suppression physique du membre et de ses mandats éligibles.                                                |
| GET     | `/members/{id}/mandates` | Historique seul, disponible dans le service réutilisable. La fiche lit l’historique inclus dans le détail. |
| POST    | `/members/{id}/mandates` | Ajout ou renouvellement de mandat.                                                                         |
| PATCH   | `/mandates/{id}`         | Édition du siège, de la fonction, de la qualité ou des dates.                                              |
| GET     | `/seats`                 | Occupation titulaire et suppléant avec `asOf=YYYY-MM-DD` facultatif.                                       |
| POST    | `/seats`                 | Création d’un siège.                                                                                       |
| PATCH   | `/seats/{id}`            | Renommage d’un siège.                                                                                      |

La liste pouvait sélectionner un membre sur un mandat historique tout en affichant un mandat courant qui ne correspondait pas au filtre. Elle fournit désormais `matchingMandate` en présence d’un filtre de mandat. `currentMandate` conserve sa sémantique. Un build de référence a aussi identifié la signature des routes à second paramètre optionnel comme incompatible avec le contrôle de types de Next.js.

## B. Fichiers et changements

| État      | Fichiers                                                                                                                    | Rôle                                                                                                                                                           |
| --------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Créés     | `src/lib/api/committee.ts`                                                                                                  | Onze opérations typées qui réutilisent le client existant.                                                                                                     |
| Créés     | `src/features/members/{committee-dialog,committee-display,mandate-form}.tsx`, `src/features/members/use-committee-query.ts` | Formulaire de mandat partagé, états de lecture et d’écriture, affichage des statuts et erreurs.                                                                |
| Créés     | `qa/committee-api.test.ts`, `docs/integration/Integration_Frontend_Backend_Committee.md`                                    | Tests du client et guide de recette.                                                                                                                           |
| Modifiés  | `src/features/members/{members-client,member-details,member-form,seats-panel}.tsx`                                          | Annuaire paginé, fiche, écritures, historique et occupation datée.                                                                                             |
| Modifiés  | `src/features/members/{mock-data,types,utils}.ts`                                                                           | Documentation des fixtures conservées, retrait de l’ancien calcul local du statut.                                                                             |
| Modifiés  | `src/lib/api/client.ts`, `src/features/ui-text.ts`, `src/components/committee-ui/committee-shell.tsx`                       | Lectures annulables avec délai maximal de 15 secondes, traductions et retrait du retour d’erreur de la simulation sur la page intégrée.                        |
| Modifiés  | `src/app/api/v1/{members,members/[id],members/[id]/mandates,mandates/[id],seats,seats/[id]}/route.ts`                       | Signatures compatibles Next.js et validation des UUID de chemin derrière le handler protégé.                                                                   |
| Modifiés  | `backend/modules/committee/committee.{dto,repository,service}.ts`                                                           | Projection du mandat filtré, rôle du compte typé et lecture des conditions métier sous le verrou partagé pour les modifications de mandat et les suppressions. |
| Modifiés  | `backend/tests/committee.test.ts`, `qa/e2e/committee.spec.ts`                                                               | Régressions de contrat, remplacement du test de présence locale et parcours PostgreSQL.                                                                        |
| Supprimés | Aucun fichier                                                                                                               | Le code de présence fictive de l’ancien onglet Sièges a été retiré.                                                                                            |

Les fixtures alimentent encore le seed et les simulations des réunions, participants, ordres du jour, décisions, actions, scrutins, documents et PV. Les notifications conservent le rapprochement existant vers les comptes seedés. Le tableau de bord signale déjà son compteur de mandats comme fictif et daté. Le rapprochement des sessions passe par `seedMemberId` pour fournir un identifiant court à la simulation. Aucune mutation de l’annuaire ne réécrit ces fixtures ni leurs historiques. Les nouveaux UUID ne deviennent pas des identifiants courts de participants fictifs.

## C. Fonctionnement

- **Annuaire.** Tous les comptes authentifiés peuvent rechercher et filtrer la liste PostgreSQL, à raison de 25 lignes par page. Plusieurs filtres de mandat s’appliquent au même mandat. Les compteurs globaux utilisent le total serveur et les occupants à la date courante. Une fiche sans mandat courant ou futur peut comporter des périodes expirées dans l’historique.
- **Écritures.** `accounts.administer` permet d’ajouter un membre et son premier mandat en une requête, de modifier ses coordonnées et de supprimer un membre éligible. La fiche indique l’état réel du lien avec un compte, son e-mail de connexion, son rôle et son statut.
- **Sièges et suppléance.** La sélection de date montre les deux qualités et ouvre la fiche depuis le nom de l’occupant. Un siège est vacant si les deux places sont libres. Créer ou modifier un mandat affecte le membre. Modifier le siège ou la qualité permet une réaffectation. Avancer la date de fin clôt la suppléance selon les contraintes métier.
- **Historique et intégrité.** Les périodes civiles sont inclusives. Le serveur calcule les statuts par rapport au jour UTC. PostgreSQL exclut les chevauchements d’un membre, d’une qualité sur un siège et des fonctions uniques. Le renouvellement crée un mandat distinct. Un mandat référencé par un vote ou une séance démarrée, clôturée ou signée est protégé. Le backend retire une participation planifiée devenue incompatible après modification des dates. Le compte lié et les références métier protègent la suppression.
- **Synchronisation.** Une écriture confirmée entraîne une nouvelle lecture de l’annuaire, des compteurs et des sièges. L’édition de mandat revient sur l’historique actualisé. Une soumission en cours bloque la répétition. Un échec conserve la saisie et le message backend. Le chargement, le résultat vide et l’échec avec réessai ont des états distincts.
- **Sécurité et erreurs.** Le cookie est transmis par le navigateur. Le serveur contrôle l’origine des écritures, la session, la capacité et les données. `400` couvre les entrées invalides, `401` la session, `403` le rôle ou l’origine, `404` un UUID absent, `409` les conflits, `500` et `503` les indisponibilités. Le client affiche la référence de requête disponible. La garde de session existante gère la reconnexion.

## D. Démarrage et commandes

Node.js 22 ou ultérieur, pnpm 10.8.1, Docker Compose, PostgreSQL 18 du dépôt et Chromium Playwright. Sous Windows, démarrer Docker Desktop. Dans un terminal Unix, remplacer `pnpm.cmd` par `pnpm`.

| Variable                                                             | Valeur locale                                                                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `APP_ORIGIN`, `BASE_URL`                                             | `http://localhost:3000` pour le démarrage standard. L’origine des écritures doit correspondre à l’adresse ouverte.       |
| `DATABASE_URL`                                                       | `postgresql://comite_dev:<mot-de-passe-encodé>@localhost:5433/comite_scientifique`.                                      |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PORT`, `POSTGRES_PASSWORD` | `comite_scientifique`, `comite_dev`, `5433`, secret du volume local.                                                     |
| `SEED_DEMO_PASSWORD`                                                 | Mot de passe de démonstration choisi lors du seed, au moins 8 caractères, au plus 1 024 octets.                          |
| `TEST_DATABASE_URL`                                                  | URL de `comite_scientifique_test` sur le port local 5433, réservée aux tests backend et BDD.                             |
| `TEST_DATABASE_SERVER_PORT`                                          | Facultatif. `5432` dans Compose. Utiliser le port réel pour une instance de recette hors Compose.                        |
| `QA_URL`                                                             | Facultatif. URL du serveur cible de Playwright. La configuration démarre par défaut Next.js sur `http://127.0.0.1:3100`. |

Préparer `.env` depuis `.env.example`, puis renseigner les variables locales avant les commandes de démarrage.

```powershell
if (-not (Test-Path -LiteralPath .env)) {
  Copy-Item -LiteralPath .env.example -Destination .env
}
pnpm.cmd install --frozen-lockfile
docker compose up -d --wait db
pnpm.cmd db:generate
pnpm.cmd db:migrate:deploy
pnpm.cmd dev
```

Exécuter `pnpm.cmd db:seed` sur une **base de démonstration** à peupler et ouvrir `http://localhost:3000/fr/sign-in`. Les migrations déjà versionnées suffisent. Pour servir la version de production, exécuter `pnpm.cmd build` puis `pnpm.cmd start`.

| Compte                                      | Rôle et données utiles                                              |
| ------------------------------------------- | ------------------------------------------------------------------- |
| `admin@comite.test`                         | Administrateur, sans membre lié.                                    |
| `president@comite.test`                     | Président, Karim Haddad.                                            |
| `secretaire@comite.test`                    | Secrétaire, Lina Amrane.                                            |
| `archives@comite.test`                      | Archiviste, Amine Cherif.                                           |
| `membre@comite.test` et `yanis@comite.test` | Membres titulaires, Nadia Bouzid et Yanis Aït Ali.                  |
| `sara@comite.test`                          | Membre suppléante, Sara Bensaïd, siège 03 partagé avec Nadia.       |
| Fares Mezi                                  | Membre d’annuaire, mandat au siège 06 jusqu’au 30 juin 2026 inclus. |

Créer une fois la base de contrôle avec `docker compose exec db createdb -U comite_dev comite_scientifique_test` et renseigner `TEST_DATABASE_URL`. Les suites backend et BDD créent ensuite leurs propres bases de rejeu.

```powershell
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd build
pnpm.cmd exec tsx --test qa/auth.test.ts qa/frontend.test.ts qa/committee-api.test.ts
pnpm.cmd test:backend
pnpm.cmd db:test
pnpm.cmd exec playwright install chromium
```

Playwright écrit des données, dont des sièges. Pour la recette navigateur, choisir un nom disponible `comite_scientifique_test_<16 caractères hexadécimaux>`. Dans le premier terminal, configurer une connexion à cette base et lancer le serveur.

```powershell
docker compose exec db createdb -U comite_dev comite_scientifique_test_b202612050000000
$env:DATABASE_URL = 'postgresql://comite_dev:<mot-de-passe-encodé>@localhost:5433/comite_scientifique_test_b202612050000000'
$env:APP_ORIGIN = 'http://127.0.0.1:3100'
pnpm.cmd db:migrate:deploy
pnpm.cmd db:seed
pnpm.cmd exec next dev --hostname 127.0.0.1 --port 3100
```

Dans le second terminal, fournir le même `SEED_DEMO_PASSWORD` et exécuter Playwright.

```powershell
$env:QA_URL = 'http://127.0.0.1:3100'
pnpm.cmd test:e2e
Remove-Item Env:QA_URL
```

## E. Checklist manuelle

Utiliser la base de recette pour toute écriture. Les cas ci-dessous partent de `/fr/members`. **Admin** désigne `admin@comite.test`. **Lecteur** désigne un autre compte authentifié du seed. Exécuter SIE-02 avant les scénarios qui utilisent QA-A et QA-B. Utiliser des noms et e-mails de recette uniques. Observer les statuts et corps dans l’onglet Réseau. Pour rejouer une écriture en console, partir de la requête de recette capturée et adapter uniquement le cas indiqué.

- [ ] **MEM-01 · Liste PostgreSQL**

  Préconditions et rôle. Seed · Lecteur.
  Étapes. Ouvrir Annuaire des membres. Comparer les lignes et le total à `GET /api/v1/members` dans Réseau.
  Attendu. Les noms, e-mails, dates et UUID correspondent à l’API.

- [ ] **MEM-02 · Recherche**

  Préconditions et rôle. Seed · Lecteur.
  Étapes. Saisir `FARES.MEZI` dans Rechercher un membre, puis une chaîne absente, puis effacer.
  Attendu. Fares seul, état vide, puis retour de la liste complète.

- [ ] **MEM-03 · Filtres cumulés**

  Préconditions et rôle. Seed · Lecteur.
  Étapes. Choisir Membre, Titulaire, Terminé et Siège 06.
  Attendu. Fares apparaît avec le mandat expiré qui satisfait les quatre filtres.

- [ ] **MEM-04 · Pagination**

  Préconditions et rôle. Au moins 26 membres de recette · Lecteur.
  Étapes. Cliquer Suivant, puis Précédent. Depuis la deuxième page, rechercher un nom précis.
  Attendu. 25 lignes au maximum, ordre stable et recherche à la page 1.

- [ ] **MEM-05 · Fiche et compte lié**

  Préconditions et rôle. Seed · Lecteur.
  Étapes. Chercher Lina, cliquer Voir Lina Amrane, lire Coordonnées puis Historique des mandats. Refaire avec Fares.
  Attendu. La fiche de Lina indique son compte actif, son rôle et son mandat. Celle de Fares montre son mandat historique.

- [ ] **MEM-06 · Création**

  Préconditions et rôle. Siège vacant QA-A · Admin.
  Étapes. Ajouter QA-01 Titulaire avec `qa-01@example.test`, QA-A, Titulaire, Membre, du 01/01/2032 au 31/01/2032.
  Attendu. `201`, ligne visible par recherche, premier mandat créé et aucun compte lié.

- [ ] **MEM-07 · Modification des coordonnées**

  Préconditions et rôle. MEM-06 · Admin.
  Étapes. Cliquer Modifier QA-01 Titulaire, modifier son nom et téléphone. Enregistrer, puis effacer le téléphone lors d’une deuxième édition.
  Attendu. `200` et coordonnées actualisées. Le téléphone est ensuite non renseigné.

- [ ] **MEM-08 · Doublon d’e-mail**

  Préconditions et rôle. MEM-06 · Admin.
  Étapes. Préparer un nouveau membre avec un mandat valide et utiliser `QA-01@EXAMPLE.TEST`.
  Attendu. `409`, message de doublon, formulaire conservé et aucune ligne supplémentaire.

- [ ] **MEM-09 · Saisie invalide**

  Préconditions et rôle. QA-A · Admin.
  Étapes. Soumettre un nom vide puis un e-mail mal formé. Rejouer un POST avec un champ JSON inconnu.
  Attendu. Blocage des champs invalides dans le navigateur et rejet `400` du corps hors contrat.

- [ ] **MEM-10 · Suppression éligible**

  Préconditions et rôle. Membre QA sans référence, distinct du membre utilisé dans les autres cas ou testé après les cas dépendants · Admin.
  Étapes. Cliquer Supprimer, annuler, puis recommencer et confirmer. Recharger et rechercher l’e-mail.
  Attendu. Annulation sans effet, `204` après confirmation et membre durablement absent.

- [ ] **MEM-11 · Suppression référencée**

  Préconditions et rôle. Seed et membre de recette lié à une réunion PostgreSQL · Admin.
  Étapes. Essayer de supprimer Sara, puis le membre de recette sans compte lié mais utilisé dans une réunion.
  Attendu. `409` dans les deux cas, motif affiché et membres conservés.

- [ ] **SIE-01 · Occupation civile**

  Préconditions et rôle. Seed · Lecteur.
  Étapes. Ouvrir Sièges et suppléances, sélectionner 30/06/2026 puis 01/07/2026, consulter le siège 06.
  Attendu. Fares occupe le siège à la première date. Le siège est vacant à la seconde.

- [ ] **SIE-02 · Création et renommage**

  Préconditions et rôle. Base de recette · Admin.
  Étapes. Ajouter QA-A. Renommer en QA-A bis avec le crayon puis revenir à QA-A. Créer QA-B.
  Attendu. `201` et `200`. Les nouveaux libellés apparaissent dans la liste et le choix de siège.

- [ ] **SIE-03 · Validation et unicité**

  Préconditions et rôle. SIE-02 · Admin.
  Étapes. Tenter un libellé vide puis QA-A à la création. Essayer de renommer QA-B en QA-A.
  Attendu. Vide bloqué, doublons rejetés en `409` et libellés préservés.

- [ ] **SIE-04 · Affectation et accès à la fiche**

  Préconditions et rôle. MEM-06 · Lecteur.
  Étapes. Lire QA-A au 15/01/2032. Cliquer sur l’occupant titulaire.
  Attendu. Le titulaire réel est visible et le lien ouvre sa fiche.

- [ ] **SIE-05 · Deux titulaires**

  Préconditions et rôle. MEM-06 · Admin.
  Étapes. Ajouter un autre titulaire de QA-A en janvier 2032 avec un nouvel e-mail.
  Attendu. `409`. Le nouveau membre est introuvable par son e-mail après le refus.

- [ ] **MAN-01 · Renouvellement**

  Préconditions et rôle. MEM-06 · Admin.
  Étapes. Ouvrir la fiche → Historique des mandats → Ajouter un mandat. Choisir QA-A, titulaire, du 01/02/2032 au 29/02/2032.
  Attendu. `201`. Deux périodes distinctes dans l’historique.

- [ ] **MAN-02 · Édition**

  Préconditions et rôle. MAN-01 · Admin.
  Étapes. Modifier le mandat de février. Mettre fin au 28/02/2032 puis enregistrer.
  Attendu. `200`, date de février actualisée, mandat de janvier conservé.

- [ ] **MAN-03 · Période invalide**

  Préconditions et rôle. Membre avec mandat éditable · Admin.
  Étapes. Saisir une fin avant le début. Rejouer via l’API avec `2032-02-30`.
  Attendu. Validation native, puis `400` sur la date impossible.

- [ ] **MAN-04 · Chevauchement propre au membre**

  Préconditions et rôle. MEM-06 · Admin.
  Étapes. Ajouter pour le même membre un mandat de suppléant sur QA-B à partir du 31/01/2032.
  Attendu. `409`, car le dernier jour de janvier est inclus.

- [ ] **MAN-05 · Fonction unique**

  Préconditions et rôle. Président du seed sous mandat · Admin.
  Étapes. Sur un siège libre, tenter un mandat de Président en 2027. Refaire avec Secrétaire ou Responsable archives.
  Attendu. `409` pour chaque fonction déjà exercée sur la période.

- [ ] **MAN-06 · Statuts et historique**

  Préconditions et rôle. Seed et MEM-06 · Lecteur.
  Étapes. Filtrer En cours, À venir puis Terminé. Ouvrir une fiche de chaque catégorie.
  Attendu. Les badges correspondent au statut côté serveur. Les périodes précédentes sont visibles dans l’historique.

- [ ] **MAN-07 · Mandat historique protégé**

  Préconditions et rôle. Mandat seedé référencé par un vote · Admin.
  Étapes. Repérer le membre et la période via le vote PostgreSQL. Modifier sa date de fin depuis la fiche.
  Attendu. `409` et date inchangée.

- [ ] **MAN-08 · Réunion planifiée**

  Préconditions et rôle. Participation PostgreSQL planifiée sous mandat éditable · Admin.
  Étapes. Relever la date de réunion en BDD. Raccourcir le mandat pour exclure la date. Relire `meeting_participants`.
  Attendu. Le backend retire la participation devenue incompatible.

- [ ] **SUP-01 · Binôme**

  Préconditions et rôle. MEM-06 · Admin.
  Étapes. Créer QA-01 Suppléant avec un nouvel e-mail, QA-A, Suppléant, janvier 2032. Ouvrir QA-A au 15/01/2032.
  Attendu. Titulaire et suppléant occupent simultanément leurs places respectives.

- [ ] **SUP-02 · Deux suppléants**

  Préconditions et rôle. SUP-01 · Admin.
  Étapes. Tenter de créer un deuxième suppléant de QA-A pour la même période.
  Attendu. `409`. Le premier suppléant reste associé à QA-A.

- [ ] **SUP-03 · Réaffectation et fin**

  Préconditions et rôle. SUP-01, QA-B disponible · Admin.
  Étapes. Modifier le mandat suppléant vers QA-B, puis fixer sa fin au 20/01/2032. Consulter QA-B les 20 et 21 janvier.
  Attendu. QA-B est occupé par le suppléant seul le 20 et vacant le 21. QA-A garde son titulaire.

- [ ] **PERM-01 · Accès par rôle**

  Préconditions et rôle. Seed · Admin, président, secrétaire, archiviste, membre et suppléante.
  Étapes. Ouvrir l’annuaire, une fiche et les sièges dans chaque session.
  Attendu. Lecture accessible à tous. Seul l’Admin voit les écritures. La suppléance conserve le rôle membre.

- [ ] **PERM-02 · Mutation directe refusée**

  Préconditions et rôle. Lecteur connecté.
  Étapes. Rejouer un POST JSON vers `/api/v1/seats` puis un PATCH vers le siège QA-A.
  Attendu. `403` et aucune modification côté serveur.

- [ ] **PERM-03 · Session absente ou expirée**

  Préconditions et rôle. Fenêtre privée puis session de recette.
  Étapes. Ouvrir `/fr/members` puis `/api/v1/members` déconnecté. Avec un formulaire admin ouvert, retirer le cookie et tenter de soumettre.
  Attendu. Redirection de page et `401` sans écriture.

- [ ] **PERM-04 · Origine non autorisée**

  Préconditions et rôle. Admin · client HTTP de recette.
  Étapes. Rejouer une mutation avec le cookie de recette et un en-tête `Origin` différent de `APP_ORIGIN`.
  Attendu. `403 ORIGIN_FORBIDDEN` et aucune écriture.

- [ ] **PERM-05 · UUID et paramètres**

  Préconditions et rôle. Lecteur.
  Étapes. Lire `/api/v1/members/m1` puis un UUID inexistant. Essayer `/api/v1/members?pageSize=101` et `/api/v1/seats?asOf=2032-02-30`.
  Attendu. `400` pour format ou paramètre invalide, `404` pour UUID inconnu.

- [ ] **UX-01 · Persistance entre sessions**

  Préconditions et rôle. MEM-06 · Admin puis Lecteur.
  Étapes. Renommer membre et siège. En fenêtre privée, se connecter comme lecteur, afficher la fiche et le siège, puis recharger.
  Attendu. Même état dans les deux sessions et après rechargement.

- [ ] **UX-02 · Persistance SQL**

  Préconditions et rôle. MEM-06 · accès PostgreSQL de recette.
  Étapes. Exécuter la requête ci-dessous avant et après édition, puis après suppression éligible.
  Attendu. Les UUID, périodes et libellés correspondent à l’interface. Après suppression, aucune ligne.

- [ ] **UX-03 · Chargement et réponses obsolètes**

  Préconditions et rôle. Session valide · Lecteur.
  Étapes. Activer un débit réseau lent, saisir plusieurs recherches rapidement puis changer deux fois de date d’occupation.
  Attendu. Chargement visible et dernières valeurs affichées, sans retour d’une ancienne réponse.

- [ ] **UX-04 · Échec HTTP et récupération**

  Préconditions et rôle. Session valide · Admin.
  Étapes. Bloquer les URL du comité dans Réseau et charger l’annuaire. Débloquer, cliquer Réessayer. Répéter pendant une édition.
  Attendu. Erreur visible et reprise. Le formulaire en échec conserve sa saisie tant que la session reste valide.

- [ ] **UX-05 · BDD indisponible**

  Préconditions et rôle. Instance de recette isolée · Lecteur.
  Étapes. Charger la page, arrêter la base de recette, changer de date de siège, puis redémarrer la base et réessayer.
  Attendu. Message d’indisponibilité du comité ou de la session, récupération au retour de la base.

- [ ] **UX-06 · Retour de mutation**

  Préconditions et rôle. Réseau ralenti · Admin.
  Étapes. Créer un siège valide puis répéter avec le même libellé.
  Attendu. État en cours, confirmation au succès, conflit avec référence de requête au doublon.

- [ ] **NR-01 · Connexion et déconnexion**

  Préconditions et rôle. Seed · Lecteur.
  Étapes. Ouvrir la page déconnecté, se connecter, puis se déconnecter et rouvrir la page.
  Attendu. Retour après connexion et accès protégé après déconnexion.

- [ ] **NR-02 · Profil**

  Préconditions et rôle. Secrétaire.
  Étapes. Vérifier Lina et son e-mail dans Profil, modifier le téléphone local et recharger.
  Attendu. Identité réelle, préférence conservée localement.

- [ ] **NR-03 · Réunions et participants**

  Préconditions et rôle. Secrétaire.
  Étapes. Ouvrir Réunions puis la réunion `r2`. Ouvrir le formulaire de modification.
  Attendu. Navigation, participants et anciens identifiants des fixtures fonctionnent.

- [ ] **NR-04 · Ordre du jour**

  Préconditions et rôle. Sara puis Président.
  Étapes. Ouvrir l’agenda de `r2` et une proposition. Vérifier les actions accessibles pour chaque rôle.
  Attendu. Lecture et actions restent conformes à la simulation et aux permissions.

- [ ] **NR-05 · Décisions et actions**

  Préconditions et rôle. Président puis Secrétaire.
  Étapes. Ouvrir les deux onglets de Décisions et actions et consulter une ligne existante.
  Attendu. Responsables, détails et commandes restent cohérents.

- [ ] **NR-06 · Votes et scrutins**

  Préconditions et rôle. Titulaire puis suppléante.
  Étapes. Ouvrir Votes et consulter un scrutin et sa représentation par siège.
  Attendu. Les votes restent reliés aux participants et mandats de la simulation.

- [ ] **NR-07 · Documents et PV**

  Préconditions et rôle. Secrétaire puis Archiviste.
  Étapes. Ouvrir Documents, un document et un PV existants.
  Attendu. Références, signataires et commandes s’affichent comme avant.

- [ ] **NR-08 · Notifications**

  Préconditions et rôle. Secrétaire.
  Étapes. Envoyer les convocations de `r2`, ouvrir la cloche et marquer les notifications comme lues.
  Attendu. Le compteur du menu et le centre restent synchronisés.

- [ ] **NR-09 · Tableau de bord, formats et langues**

  Préconditions et rôle. Lecteur.
  Étapes. Ouvrir le tableau de bord et les fenêtres Membres sur ordinateur, tablette et mobile. Tester aussi `/en/members` et `/ar/members`.
  Attendu. Les données du tableau de bord restent signalées comme fictives. Le tableau défile dans son conteneur et les dialogues restent utilisables.

```sql
SELECT m.id, m.full_name, s.label, a.kind, a.start_date, a.end_date
FROM members m
LEFT JOIN mandates a ON a.member_id = m.id
LEFT JOIN seats s ON s.id = a.seat_id
WHERE m.email = 'qa-01@example.test'
ORDER BY a.start_date;
```

## F. Résultats des tests automatisés

Recette exécutée sur des bases isolées. La configuration locale et les données de développement ont été préservées. La suite navigateur a utilisé le build de production, servi par `pnpm.cmd start --hostname 127.0.0.1 --port 3100`, avec `APP_ORIGIN` et `QA_URL` réglés sur `http://127.0.0.1:3100`.

| Commande ou contrôle                                                                    | Résultat final                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm.cmd typecheck`                                                                    | TypeScript réussi.                                                                                                                                                                                                     |
| `pnpm.cmd lint`                                                                         | ESLint réussi. Les fichiers backend et QA modifiés ont également été contrôlés avec `pnpm.cmd exec eslint`.                                                                                                            |
| `pnpm.cmd build`                                                                        | Build de production réussi. Le build de référence échouait sur la signature des routes du comité.                                                                                                                      |
| `pnpm.cmd exec tsx --test qa/auth.test.ts qa/frontend.test.ts qa/committee-api.test.ts` | 7 tests réussis.                                                                                                                                                                                                       |
| `pnpm.cmd test:backend`                                                                 | 43 tests réussis sur PostgreSQL 18.7, dont authentification, permissions et comité.                                                                                                                                    |
| `pnpm.cmd db:test`                                                                      | 27 tests réussis sur PostgreSQL 18.7. Un essai sur PostgreSQL 17 avait échoué sur la version de `btree_gist` et sur un SQLSTATE de contrainte de session. Les assertions d’origine ont passé sur la version du projet. |
| `pnpm.cmd test:e2e`                                                                     | 54 tests réussis sur Chromium, soit 18 sur chacun des formats ordinateur, tablette et mobile. Parcours du comité, authentification, profil et modules adjacents.                                                       |
| Écritures HTTP suivies de lectures SQL directes                                         | Création atomique, édition des coordonnées, ajout et édition de mandat vérifiés en SQL avec les mêmes UUID. Après suppression, aucune ligne de membre ni de mandat ne subsistait pour le membre de recette.            |

Un premier parcours ciblé sur le serveur de développement a expiré sur le formulaire de connexion pendant les recompilations. Le parcours complet a réussi sur le build de production. Le pilote `pg` a signalé la dépréciation des requêtes concurrentes sur une connexion. Aucun échec automatisé ne reste sur l’environnement cible. Les 47 scénarios de la checklist sont proposés pour la recette manuelle.

## G. Fonctionnalités et limites

| Fonctionnalité                            | État                         | Portée                                                                                                                           |
| ----------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Annuaire, recherche, filtres et écritures | Intégré                      | Liste, détail, ajout atomique, édition et suppression éligible.                                                                  |
| Compte associé                            | Lecture intégrée             | L’API affiche le lien existant. La modification du lien et la création de compte sont hors contrat.                              |
| Sièges                                    | Intégré                      | Consultation datée, création et renommage. Suppression de siège hors contrat.                                                    |
| Mandats                                   | Intégré                      | Historique, statuts, ajout, renouvellement et édition autorisée. Suppression autonome hors contrat.                              |
| Suppléance                                | Intégré par mandat           | Co-occupation, changement de siège ou de qualité et fin de période. Aucun endpoint d’association directe ou de retrait autonome. |
| Désactivation de membre                   | Hors contrat                 | Le modèle Member n’expose pas de statut de désactivation.                                                                        |
| Présence et représentation effective      | Simulation dans les scrutins | L’écran des sièges affiche l’occupation par mandat. Le calcul de représentation dépend des présences du scrutin.                 |
| Modules adjacents                         | Compatibilité temporaire     | Fixtures, identifiants courts et historiques simulés restent indépendants des UUID du comité.                                    |
