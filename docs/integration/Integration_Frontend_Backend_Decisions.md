# Intégration frontend-backend des décisions et délibérations

## État initial et écarts résolus

La liste et la création de décisions utilisaient le store de démonstration. Le prototype attribuait une référence et une date dans le navigateur, liait un éventuel point d’agenda et calculait l’issue des scrutins localement. Le backend fournissait déjà la liste, le détail et la création des décisions, ainsi que les opérations transactionnelles de scrutin.

| Point comparé               | Règle appliquée                                                                                                                                                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Consultation                | Le prototype limitait la liste du membre aux adoptions. Le contrat Décisions partage le périmètre des réunions pour la liste et le détail. L’interface applique les décisions accessibles retournées par l’API, y compris les issues en attente ou rejetées dans ce périmètre |
| Création                    | Président uniquement en réunion `IN_PROGRESS`. Le serveur affecte la référence `DEC-YYYY-XXXX`, le jour de la séance, `PENDING` et la provenance vide. Les plafonds du formulaire suivent le contrat serveur, 250 caractères pour le titre et 10 000 pour la description      |
| Point d’agenda              | Le prototype exigeait un point validé. L’API vérifiait seulement sa réunion. Le formulaire utilise l’agenda officiel et le service valide à la fois la réunion et l’état `APPROVED`. Les décisions existantes restent consultables                                            |
| Recherche                   | Le prototype recherchait la référence, le titre, la description et le nom de la réunion. Le service filtre ces quatre champs avant la pagination. Le tri suit le jour de séance décroissant puis l’UUID                                                                       |
| Modification et suppression | Les routes ordinaires exposent la création et la lecture. Les décisions définitives font l’objet d’une protection SQL. Les anciens contrôles locaux de décision ont été retirés                                                                                               |
| Publication                 | La clôture avec quorum produit le statut définitif et les avis aux participants actifs dans la même transaction. La matrice réserve une éventuelle commande distincte de publication à un arbitrage                                                                           |
| Sans quorum                 | Le résultat est figé, la décision reste `PENDING`, `finalSource` reste vide et l’API projette `QUORUM_NOT_REACHED`. La contrainte d’un scrutin par décision interdit un second vote                                                                                           |
| Import historique           | La provenance `HISTORICAL_IMPORT` est affichée séparément de la provenance `BALLOT`. Les décisions importées peuvent être définitives sans scrutin. Leurs références sont conservées                                                                                          |
| Archives et dépendances     | Le droit d’archivage de l’archiviste relève du service Archives prévu au sprint 03. Les lignes Actions et les instantanés PV existants conservent leur provenance et leurs références                                                                                         |

Sources de référence [livrable Décisions](../backend/DECISIONS_DELIBERATIONS_BACKEND.md), [spécification Décisions](../backend/sprint02/SPEC_BACKEND_DECISIONS.md), [spécification Scrutins](../backend/sprint02/SPEC_BACKEND_SCRUTINS.md), [matrice des permissions](../ROLES_ET_PERMISSIONS.md) et [règles d’intégrité](../database/REGLES_INTEGRITE.md).

## Architecture et endpoints

Les services typés `src/lib/api/decisions.ts` et `src/lib/api/ballots.ts` réutilisent `client.ts`, les enveloppes `data` et `page`, le cookie de session et `useApiQuery`. Les DTO réseau proviennent des types serveur. Les dates de décision utilisent le jour civil renvoyé par PostgreSQL. Une écriture réussie recharge les projections utiles.

| Route relative à `/api/v1`            | Utilisation                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| GET `/decisions`                      | Liste paginée et compteurs filtrés par `meetingId`, `status`, `q`, `page`, `pageSize`       |
| GET `/decisions/{id}`                 | Détail, état de séance, provenance, motif de blocage et lien de scrutin                     |
| POST `/meetings/{id}/decisions`       | Création de `title`, `description?`, `agendaProposalId?`                                    |
| GET `/meetings`, GET `/meetings/{id}` | Sélection paginée de séances en cours et état courant de la séance choisie                  |
| GET `/meetings/{id}/agenda`           | Liste officielle des points admissibles au rattachement                                     |
| GET `/ballots`, GET `/ballots/{id}`   | Recherche par référence ou titre, liste par état, détail et résultats enregistrés           |
| POST `/decisions/{id}/ballot`         | Ouverture et seuils décimaux de quorum et de majorité                                       |
| PATCH `/ballots/{id}/thresholds`      | Ajustement des seuils par la présidence avant clôture                                       |
| PUT et DELETE `/ballots/{id}/my-vote` | Dépôt, remplacement et retrait du vote du siège représenté                                  |
| POST `/ballots/{id}/close`            | Clôture et écriture atomique du résultat, de la décision, de l’audit et des avis définitifs |
| GET `/decisions/inbox?page=…`         | Avis du destinataire authentifié. Les avis archivés ou retirés sont exclus de cette lecture |

La page combinée **Décisions et suivi des actions** garde ses onglets. Le bouton **Décisions** de la fiche Réunions ouvre la liste filtrée par UUID. La présidence dispose d’une commande de création pendant la séance. Le lien vers un point d’agenda utilise son UUID et repasse par son périmètre de lecture. L’écran **Votes et résultats** lit les scrutins réels et réutilise les mêmes commandes que le détail d’une décision. Les avis de décision sont consultables en lecture seule dans le centre de notifications. Les liens historiques connus sont calculés avec les UUID du seed. Une fixture jamais importée ou une ressource invisible reste introuvable.

## Permissions et intégrité

| Rôle           | Lecture des décisions et scrutins                    | Création de décision  | Gestion de scrutin                        | Vote                                | Archivage métier                                                                                                          |
| -------------- | ---------------------------------------------------- | --------------------- | ----------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Président      | Toutes les réunions                                  | Pendant `IN_PROGRESS` | Ouvrir, paramétrer et clôturer selon état | Si représentant éligible            | —                                                                                                                         |
| Secrétaire     | Toutes les réunions                                  | —                     | —                                         | Si représentant éligible            | —                                                                                                                         |
| Titulaire      | Réunions auxquelles son membre participe             | —                     | —                                         | Si présent et mandat valide         | —                                                                                                                         |
| Suppléant      | Réunions auxquelles son membre participe             | —                     | —                                         | Si présent et représentant effectif | —                                                                                                                         |
| Archiviste     | Participations et séances clôturées ou avec PV signé | —                     | —                                         | —                                   | Droit prévu pour une décision définitive de séance clôturée ou avec PV signé. Commande réservée au futur service Archives |
| Administrateur | Toutes les décisions                                 | —                     | —                                         | —                                   | —                                                                                                                         |

La liste, le détail et les liens directs appliquent la politique des réunions. Le frontend masque les commandes non autorisées. Le backend revalide l’acteur, les capacités et l’état sous le verrou transactionnel avant création, vote ou clôture. Les seuils utilisent le contrat du scrutin. Le navigateur affiche le vote du compte connecté et les résultats agrégés enregistrés par le serveur.

| Transition ou garantie        | Contrôle                                                                                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nouvelle décision → `PENDING` | Président en séance. L’API rejette les champs de statut ou de provenance fournis par le client. La référence est unique et l’écriture est auditée                                           |
| `PENDING` → scrutin `OPEN`    | Président en séance, décision toujours en attente et absence de scrutin précédent                                                                                                           |
| Scrutin `OPEN` → vote         | Titulaire présent prioritaire. À défaut, suppléant présent représentant le siège. Le backend déduit le mandat et la participation, avec un vote par siège                                   |
| Scrutin `OPEN` → `CLOSED`     | Président en séance. Le quorum compte les sièges représentés et la majorité ne compte que les suffrages exprimés. L’égalité au seuil ne suffit pas                                          |
| Avec quorum                   | `ADOPTED` ou `REJECTED` avec `finalSource=BALLOT`. Publication aux comptes actifs des participants                                                                                          |
| Sans quorum                   | `PENDING` et `QUORUM_NOT_REACHED`, scrutin clos et aucun second tour                                                                                                                        |
| Après clôture                 | SQL fige scrutin, votes, résultat et décision définitive. L’exception d’archivage est réservée à sa commande métier                                                                         |
| Liens intermodules            | Clés composites entre décision, réunion et agenda, entre scrutin et décision, et entre vote, participation et mandat. L’API refuse les points d’une autre réunion et les points non validés |

Les lectures paginées utilisent un instantané PostgreSQL cohérent. Les erreurs d’entrée renvoient 400, d’authentification 401 et d’autorisation 403. Les ressources hors périmètre renvoient 404. Une séance incompatible ou un scrutin déjà traité renvoient 409. Un rattachement inter-réunions ou un point non validé renvoie 422. Le schéma Prisma et les sept migrations existantes suffisent.

## Modifications

- **Backend.** `backend/modules/deliberations/decisions.{dto,repository,service}.ts` ajoute la projection de la séance, les filtres, l’exigence de validation du point, la revalidation de session et la boîte d’avis. Les fichiers `ballots.{dto,repository,service}.ts` ajoutent la recherche paginée par décision. La clôture et le calcul utilisent le service de scrutin existant.
- **Routes.** Les routes de décisions et de scrutins emploient des signatures explicites compatibles avec le build Next.js. Les listes rejettent les paramètres répétés. `src/app/api/v1/decisions/inbox/route.ts` expose les avis personnels.
- **Frontend.** Les nouveaux services API alimentent `decision-badge.tsx`, `decision-details.tsx`, `decisions-table.tsx` et `connected-ballot.tsx` dans `src/features/decisions/`. `decision-form.tsx`, `decisions-actions-client.tsx` et `votes-client.tsx` utilisent les opérations réelles. Les trois composants de scrutin de démonstration devenus sans appel ont été retirés et la génération locale de référence a été supprimée.
- **Cohérence.** Les pages Actions et Votes résolvent les anciens liens, la fiche Réunions donne accès aux décisions, et les compteurs de décisions du tableau de bord lisent l’API. Le centre de notifications affiche les avis de clôture. L’écran Documents a remplacé la commande locale d’archivage des décisions par un lien vers leur consultation. Le reste du suivi d’actions et la génération de PV restent dans leur périmètre de démonstration.
- **Validation.** Tests d’intégration complétés dans `backend/tests/decisions.test.ts`, contrats client dans `qa/decisions-api.test.ts` et scénario de bout en bout dans `qa/e2e/committee.spec.ts`. La langue de l’interface suit les dictionnaires français, anglais et arabe existants.

## Exécution et résultats

Depuis la racine, Node.js 22+, pnpm 10 et Docker sont requis. Configurer le projet avec `.env.example`, dont `DATABASE_URL` et `APP_ORIGIN`, puis démarrer PostgreSQL. Le mot de passe de recette vient de `SEED_DEMO_PASSWORD`.

```powershell
pnpm.cmd install --frozen-lockfile
docker compose up -d --wait db
pnpm.cmd db:migrate:deploy
pnpm.cmd db:generate
pnpm.cmd dev
```

Ouvrir `/fr/actions?view=decisions` ou **Décisions** depuis la fiche Réunions. Pour les tests, utiliser une base jetable migrée et peuplée avec `pnpm.cmd db:seed`. Les suites backend et SQL utilisent `TEST_DATABASE_URL` sur une base de contrôle isolée et `TEST_DATABASE_SERVER_PORT=5432` pour identifier le serveur. Playwright utilise `DATABASE_URL` vers la base de recette et `QA_URL` si le serveur de recette est déjà démarré.

```powershell
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd build
pnpm.cmd test:backend
pnpm.cmd db:test
pnpm.cmd exec tsx --test qa/auth.test.ts qa/frontend.test.ts qa/committee-api.test.ts qa/accounts-profile-api.test.ts qa/meetings-api.test.ts qa/decisions-api.test.ts
pnpm.cmd test:e2e
```

| Validation                                              | Résultat                                                                                                                                                                |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd build` | Réussis avec la configuration standard de Next.js                                                                                                                       |
| Tests de contrats frontend                              | 14 réussis, avec les services Décisions et Scrutins                                                                                                                     |
| Suites backend sur PostgreSQL isolé, exécutées en série | 120 réussis, dont les permissions, les issues de scrutin et le refus d’un point non validé                                                                              |
| `pnpm.cmd db:test`                                      | 27 réussis, dont les contraintes de référence et d’immuabilité                                                                                                          |
| Parcours Décisions Playwright ciblé sur ordinateur      | Création en séance, vote, clôture, avis au secrétaire et relecture dans Votes réussis                                                                                   |
| `pnpm.cmd test:e2e`                                     | 72 réussis, 0 échoué en 5,2 minutes. 24 scénarios par format Chromium sur ordinateur, tablette et mobile                                                                |
| Contrôles Chromium complémentaires à 390 px             | 4 réussis. Historique en anglais et en arabe RTL, lecture par l’archiviste et refus pour l’administrateur sans membre lié                                               |
| Lecture directe de PostgreSQL                           | Rattachement au point approuvé, résultat `ADOPTED`, provenance `BALLOT`, avis aux deux rôles participants et événements `DECISION_CREATED` et `BALLOT_CLOSED` constatés |

Les validations ont utilisé un PostgreSQL de recette isolé. Le serveur a signalé l’avertissement de dépréciation du pilote `pg` déjà relevé lors des intégrations précédentes. La checklist reste à exécuter manuellement.

## Recette manuelle

Préparer deux réunions PostgreSQL de recette avec le secrétaire `secretaire@comite.test`, **Délibérations QA** et **Délibérations QA bis**, les **15 et 16 février 2027**, de **09:00 à 11:00**, en **Salle QA**. Inviter le président, le secrétaire, Nadia et Sara à la première, et garder Yanis hors de sa composition. Ajouter un point validé et un point en attente. Ouvrir des sessions séparées pour comparer les rôles.

- [ ] **DEC-01 — Création hors séance.** Président `president@comite.test`. Ouvrir la fiche de la réunion planifiée, chercher la commande **Nouvelle décision**, puis tenter le POST par l’API. Le bouton est absent de la fiche et le serveur renvoie 409.
- [ ] **DEC-02 — Création en séance.** Président. Valider **Calendrier QA**, démarrer la première séance, puis ouvrir **Nouvelle décision** dans la fiche. Saisir **Adopter le calendrier QA**, **Calendrier détaillé** et le point validé. La fiche affiche une référence serveur, la date de réunion et **En attente**. Recharger et vérifier l’audit `DECISION_CREATED`.
- [ ] **DEC-03 — Rattachement facultatif et provenance.** Président. Créer **Rapport QA** sans choisir de point. L’API enregistre une FK nulle. Vérifier par appel direct qu’un point en attente de la même séance et un point approuvé de la seconde séance renvoient 422. Un corps contenant `status`, `reference` ou `finalSource` renvoie 400.
- [ ] **DEC-04 — Secrétaire et permissions d’écriture.** Secrétaire. Rechercher **Calendrier détaillé** dans Décisions. Lire la fiche et vérifier l’absence de création, d’ouverture, de paramétrage et de clôture. L’appel direct de création ou d’ouverture est refusé avec 403.
- [ ] **DEC-05 — Titulaire, suppléante et visibilité.** Nadia `membre@comite.test` puis Sara `sara@comite.test`. Ouvrir la liste depuis la séance. Lire les décisions en attente et définitives accessibles. Avec Yanis `yanis@comite.test`, ouvrir les mêmes liens UUID. La séance et les décisions associées sont absentes de sa liste et les liens directs renvoient 404.
- [ ] **DEC-06 — Archiviste et administrateur.** `archives@comite.test` sans invitation. Contrôler le refus avant clôture, puis l’accès en lecture après clôture. L’administrateur `admin@comite.test` sans membre lié voit la séance et ses décisions avant et après clôture. Vérifier que ces rôles n’obtiennent ni commande de gestion ni commande de vote.
- [ ] **DEC-07 — Ouverture et seuils.** Président. Ouvrir **Adopter le calendrier QA** et saisir **60** et **50**. Modifier la majorité à **50,50**. Un seuil de **101** est refusé. Vérifier qu’un second scrutin ne peut pas être ouvert pour la même décision.
- [ ] **DEC-08 — Représentation.** Secrétaire. Marquer Nadia et Sara présentes. Avec Nadia, voter, remplacer puis retirer son vote. Avec Sara, vérifier l’absence de commande de vote. Marquer Nadia absente et rouvrir avec Sara. Elle représente désormais le siège. Le vote éventuellement devenu inéligible est retiré du scrutin ouvert.
- [ ] **DEC-09 — Clôture avec quorum.** Président. Pour une recette à deux participants présents, définir le quorum à **1** et la majorité à **50**. Voter **Pour**, confirmer **Clôturer le scrutin**. La décision devient adoptée avec provenance `BALLOT`. Recharger **Votes et résultats**, puis ouvrir son avis depuis le compte secrétaire participant.
- [ ] **DEC-10 — Rejet et égalité.** Président. Sur un autre point, régler quorum **1**, majorité **50**, faire voter un représentant **Pour** et un autre **Contre**. À clôture, la décision est rejetée. Les votes et seuils restent figés. Les comptes invités reçoivent l’avis.
- [ ] **DEC-11 — Clôture sans quorum.** Président. Sur **Rapport QA**, laisser un seul siège représenté, régler **100** et clôturer. Le résultat indique **Quorum non atteint** et la décision reste en attente. Les commandes de réouverture et de second scrutin sont absentes.
- [ ] **DEC-12 — Cohérence de clôture de séance.** Président. Tenter de clôturer la réunion avec un scrutin ouvert. L’API refuse. Clôturer les scrutins ouverts puis la séance. Vérifier que les commandes de création et vote disparaissent et que les résultats restent consultables.
- [ ] **DEC-13 — Historique et dépendances.** Président. Ouvrir les liens de seed `/fr/actions?decision=d4` et `/fr/votes?ballot=vote-2`. Vérifier la provenance historique du premier et l’instantané du second. Ouvrir les onglets Actions et Documents, puis un PV de démonstration. Les fixtures et captures de ces modules gardent leur cohérence et leurs opérations restent identifiées comme locales.
- [ ] **DEC-14 — Recherche et persistance intermodules.** Secrétaire. Rechercher une référence, la description et le nom de séance, puis filtrer par statut. Comparer la liste consultée depuis Réunions, les avis et les compteurs du tableau de bord. Vérifier les mêmes UUID et issues dans `decisions`, `ballots`, `ballot_results` et `notifications`.
- [ ] **DEC-15 — Responsive et langues.** Ouvrir les pages Décisions et Votes en français, anglais et arabe à 390 px. Vérifier que les listes restent utilisables, que les modales défilent en hauteur et que la direction arabe est RTL.
- [ ] **DEC-16 — Historique définitif.** Une fois le scrutin clôturé, ouvrir la décision avec le président et l’archiviste autorisé. Vérifier l’accès en lecture et l’absence de commandes de modification ou de suppression. Depuis les outils du navigateur, envoyer un `PATCH` ou un `DELETE` à `/api/v1/decisions/{id}`. L’API renvoie 405. Relire la décision, son lien d’agenda et son scrutin.

## Limites

Le suivi des actions de démonstration continue à utiliser ses propres fixtures. Le rattachement d’une action PostgreSQL à une nouvelle décision dépend des endpoints Actions. Le contrat backend `requireAdoptedDecisionForAction` est disponible pour cette intégration. Les PV signés sont consultés à partir de leur instantané. L’archivage serveur de la décision et une éventuelle commande de publication indépendante suivent les spécifications correspondantes.
