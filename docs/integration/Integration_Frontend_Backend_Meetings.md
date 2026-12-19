# Intégration frontend-backend des réunions

L’entrée **Ordres du jour** et les avis de propositions sont désormais documentés dans [l’intégration Agenda](Integration_Frontend_Backend_Agenda.md). Le tableau de bord et les autres modules suivent leur périmètre décrit ci-dessous.

## A. Analyse initiale

Le frontend enregistrait les réunions, invitations, présences, changements d’état et événements d’audit dans le store de démonstration du navigateur. Les filtres, le calendrier, les propositions, les scrutins, les actions et les PV utilisaient des identifiants courts tels que `r2`. Le backend fournissait déjà dix opérations sur les réunions, des opérations d’agenda, des DTO Zod, une autorisation par capacité, des transactions Prisma et des écritures persistantes dans les notifications et l’audit. Il n’exposait aucune lecture des notifications reçues. Les réunions et mandats du seed avaient déjà des UUID stables.

La comparaison couvre aussi la logique `demo-business` et `demo-visibility`, le schéma Prisma et les migrations. Les documents de référence sont le [livrable Réunions](../backend/MEETINGS_REUNIONS_BACKEND.md), les [spécifications Réunions](../backend/SPEC_BACKEND_REUNIONS.md) et [Ordre du jour](../backend/SPEC_BACKEND_ORDRE_DU_JOUR.md), la [matrice des permissions](../ROLES_ET_PERMISSIONS.md), les [règles d’intégrité](../database/REGLES_INTEGRITE.md), les [protections SQL](../database/PROTECTIONS_SQL.md) et les intégrations [authentification](Integration_Frontend_Backend_Authentification.md), [comité](Integration_Frontend_Backend_Committee.md), [comptes](Integration_Frontend_Backend_Accounts.md) et [profil](Integration_Frontend_Backend_Profile.md).

### Contrats HTTP utilisés

Les chemins ci-dessous sont relatifs à `/api/v1`. Les lectures simples et mutations utilisent l’enveloppe `data` du client commun. Les listes exposent aussi `page.number`, `page.size` et `page.total`. Les identifiants de réunion, de participant, de membre, de mandat, de siège et de proposition sont des UUID.

| Méthode et chemin                      | Entrée principale                                                                        | Résultat                                                                                       |
| -------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| GET `/meetings`                        | `q`, `status`, `from`, `to`, `page`, `pageSize`                                          | Résumés visibles, invitations et nombre de participants                                        |
| POST `/meetings`                       | `title`, `meetingDate`, `startTime`, `endTime`, `location`, `description?`, `memberIds?` | Réunion planifiée et détail                                                                    |
| GET `/meetings/{id}`                   | UUID                                                                                     | Détail, participants, mandats, présences, représentation, agenda et nombre de scrutins ouverts |
| PATCH `/meetings/{id}`                 | Champs partiels de la création, dont `memberIds?`                                        | Détail après mise à jour atomique                                                              |
| PUT `/meetings/{id}/participants`      | `{ memberIds }`                                                                          | Composition complète mise à jour                                                               |
| POST `/meetings/{id}/invitations`      | Corps vide                                                                               | Détail et lancement des convocations                                                           |
| PATCH `/meetings/{id}/attendance`      | `{ entries: [{ participantId, attendance }] }`                                           | Détail après enregistrement de valeurs `null`, `true` ou `false`                               |
| POST `/meetings/{id}/cancel`           | Corps vide                                                                               | Détail annulé                                                                                  |
| POST `/meetings/{id}/start`            | Corps vide                                                                               | Détail en cours                                                                                |
| POST `/meetings/{id}/close`            | Corps vide                                                                               | Détail clôturé ou conflit                                                                      |
| GET `/meetings/inbox`                  | `page`                                                                                   | Convocations, avis de changement et annulations personnels actifs, en lecture seule            |
| GET `/meetings/{id}/agenda`            | UUID                                                                                     | Agenda validé et ordonné                                                                       |
| GET `/agenda-proposals`                | `meetingId`, `page`                                                                      | Propositions accessibles                                                                       |
| POST `/meetings/{id}/agenda-proposals` | `title`, `description?`                                                                  | Nouveau point proposé                                                                          |
| PATCH `/agenda-proposals/{id}`         | Titre et/ou description                                                                  | Proposition modifiée ou reproposée                                                             |
| DELETE `/agenda-proposals/{id}`        | UUID et origine autorisée                                                                | Retrait de la proposition propre et réponse 204                                                |
| POST `/agenda-proposals/{id}/review`   | `decision`, `reviewNote` obligatoire pour le rejet                                       | Proposition validée ou rejetée et motif                                                        |
| PUT `/meetings/{id}/agenda/order`      | `{ proposalIds }` dans l’ordre voulu                                                     | Ordre complet des points validés                                                               |

La liste utilise des bornes de dates inclusives et une recherche par titre, lieu ou description. Le tri passe de la date décroissante du prototype au tri croissant du contrat, par date, heure puis UUID. Le formulaire consulte les sièges à la date de réunion via le service Comité existant. Les dates civiles utilisent `YYYY-MM-DD` et les heures `HH:mm` en `Africa/Algiers`. Le calendrier présente les heures civiles de la séance.

## B. Règles métier et matrice frontend-backend

| Règle du parcours initial                                                                    | Garantie après intégration                                                                                                                                                                                          | Écart ou décision documentée                                                                                                  |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Liste, calendrier et détail respectent la visibilité de l’acteur                             | Filtre serveur commun. Lecture 404 pour une réunion inconnue ou hors périmètre                                                                                                                                      | Les filtres s’appliquent aux données PostgreSQL dès la requête                                                                |
| Secrétaire planifie, modifie, convoque et annule                                             | `meetings.manage`, état `PLANNED`, validation et audit transactionnels                                                                                                                                              | Les invités sans compte actif restent participants, sans notification                                                         |
| Les invités ont un mandat valable à la date et les bornes de mandat sont inclusives          | Choix issu des sièges datés, mandat résolu côté serveur, intégrité des clés étrangères                                                                                                                              | La date et la composition peuvent être corrigées ensemble. Un mandat incompatible déclenche 422 et aucune écriture            |
| Les convocations sont ciblées et le renvoi volontaire est possible                           | Participants actuels avec compte actif. Une ligne par destinataire et par envoi. Le renvoi est volontaire                                                                                                           | La visibilité repose sur la participation, même avant envoi. Le centre expose les avis reçus, sans simuler l’envoi            |
| Replanification après convocation                                                            | Changement de date, heures, salle ou composition. Union des anciens et nouveaux participants, comptes actifs (MET-26)                                                                                               | Titre et description seuls suivent le contrat V1 et n’envoient pas d’avis. Le prototype était plus large                      |
| Annulation et conservation historique                                                        | Changement d’état. Avis ciblé sur les comptes actifs ayant réellement reçu une convocation, y compris si leur participation a depuis été retirée (spécification Réunions, écritures et historique, et matrice §4.2) | Une notification de simple révision ne vaut pas convocation. Le lien d’un ancien invité reste soumis à la visibilité actuelle |
| Proposition et lecture de l’ordre du jour                                                    | Les invités avec `agenda.readProposals` lisent aussi les propositions des collègues. Les autres lecteurs voient l’agenda validé                                                                                     | La fiche API masquait auparavant ces propositions aux membres. Correction alignée sur la matrice                              |
| Auteur peut modifier ou retirer. Président valide, rejette avec motif et ordonne             | Réunion planifiée, contrôle d’auteur et de rôle sur le serveur, contrôle de la permutation intégrale                                                                                                                | L’édition d’un point rejeté conserve son statut. La resoumission et le réexamen direct restent à arbitrer                     |
| Le président démarre seulement avec un participant et un point approuvé                      | Contrôles serveur 409, verrou de réunion, horodatage et audit                                                                                                                                                       | Les actions de préparation restent gelées après démarrage                                                                     |
| Trois valeurs de présence et saisie groupée                                                  | `null` non renseigné, `true` présent et `false` absent. Modification réservée à la présidence et au secrétariat pendant la séance                                                                                   | L’API renvoie les états effectifs après écriture                                                                              |
| Le titulaire présent représente son siège. Un suppléant présent le représente en son absence | Calcul serveur à partir des mandats de participation valables à la date, un représentant par siège                                                                                                                  | Le client affiche le résultat officiel, y compris en consultation historique                                                  |
| Perte de représentation pendant un scrutin ouvert                                            | Retrait transactionnel du vote du représentant sortant (MET-10). Historique des scrutins clos protégé en SQL                                                                                                        | Le frontend des scrutins reste sur ses données de démonstration. Le retrait concerne les bulletins PostgreSQL                 |
| La clôture exige l’absence de scrutin ouvert                                                 | Contrôle serveur 409 sous verrou. Indication dans la fiche. Préparation, agenda et présences figés                                                                                                                  | Le prototype avertissait aussi des points non traités. Le workflow Décisions/PV intégré à ces points manque encore            |
| Le PV signé termine le workflow et protège l’historique                                      | Statut existant consultable, protections SQL vérifiées                                                                                                                                                              | Rédaction, signature et événement de transition restent à raccorder au module PV                                              |
| Réunions annulées, clôturées et signées conservent leurs références                          | Aucun endpoint de suppression. Écritures refusées hors de leur état applicable                                                                                                                                      | Les données et les UUID existants sont préservés                                                                              |

### États et transitions

| État avant                    | Action                                              | Rôle                                        | État après       | Condition principale                                          |
| ----------------------------- | --------------------------------------------------- | ------------------------------------------- | ---------------- | ------------------------------------------------------------- |
| Aucun                         | Planifier                                           | Secrétaire                                  | `PLANNED`        | Champs valides. Participants éventuels éligibles              |
| `PLANNED`                     | Modifier, remplacer les participants, convoquer     | Secrétaire                                  | `PLANNED`        | Les convocations demandent au moins un participant            |
| `PLANNED`                     | Proposer, modifier sa proposition, revoir, ordonner | Auteur autorisé ou président selon l’action | `PLANNED`        | Capacité et visibilité, motif en cas de rejet                 |
| `PLANNED`                     | Annuler                                             | Secrétaire                                  | `CANCELLED`      | Historique conservé et avis ciblés                            |
| `PLANNED`                     | Démarrer                                            | Président                                   | `IN_PROGRESS`    | Un participant et un point validé minimum                     |
| `IN_PROGRESS`                 | Renseigner les présences                            | Président ou secrétaire                     | `IN_PROGRESS`    | UUID de participants de la réunion, représentation recalculée |
| `IN_PROGRESS`                 | Clôturer                                            | Président                                   | `CLOSED`         | Aucun scrutin ouvert                                          |
| `CLOSED`                      | Signer le PV                                        | Workflow PV                                 | `MINUTES_SIGNED` | Statut consultable, signature hors périmètre de cette API     |
| `CANCELLED`, `MINUTES_SIGNED` | Consulter                                           | Selon visibilité                            | Inchangé         | Aucune transition inverse                                     |

### Permissions

« Invité » désigne un participant rattaché au membre du compte. La représentation conditionne le vote, pas la visibilité de la réunion. Un compte sans membre ne remplit pas ce critère.

| Rôle             | Réunions visibles                      | Planifier, modifier, convoquer, annuler | Démarrer, clôturer | Présences en cours | Agenda                                                                    |
| ---------------- | -------------------------------------- | --------------------------------------- | ------------------ | ------------------ | ------------------------------------------------------------------------- |
| Administrateur   | Toutes les réunions                    | —                                       | —                  | —                  | Tous les états des propositions                                           |
| Président        | Toutes                                 | —                                       | Oui                | Oui                | Toutes les propositions, proposer si rattaché, valider, rejeter, ordonner |
| Secrétaire       | Toutes                                 | Oui                                     | —                  | Oui                | Toutes les propositions, proposer si rattaché                             |
| Archiviste       | Invité, ou réunion clôturée / PV signé | —                                       | —                  | —                  | Validé sur les réunions visibles                                          |
| Membre titulaire | Invité                                 | —                                       | —                  | —                  | Validé et propositions. Proposer et gérer ses propres points              |
| Membre suppléant | Invité, même sans représentation       | —                                       | —                  | —                  | Même lecture et propositions que le titulaire                             |

Tous les comptes actifs ayant `notifications.self` peuvent consulter leurs propres avis. La session et les capacités sont revalidées dans les écritures sous verrou. L’interface masque les commandes indisponibles et chaque endpoint applique sa propre autorisation.

## C. Modifications

| Fichiers                                                                                                                                                                                                                                                                                  | Rôle                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Nouveaux `src/lib/api/meetings.ts`, `src/lib/api/meeting-agenda.ts`                                                                                                                                                                                                                       | Contrats typés à partir des DTO serveur, pagination et réutilisation de `client.ts`                                                          |
| Nouveaux `src/features/meetings/meeting-agenda.tsx`, `meeting-display.ts`                                                                                                                                                                                                                 | Agenda contextualisé, ordre et libellés de présentation                                                                                      |
| Nouveau `src/app/api/v1/meetings/inbox/route.ts`, nouveau `src/features/notifications/meeting-notices.tsx`                                                                                                                                                                                | Projection paginée des avis personnels et liens vers les vraies réunions                                                                     |
| Nouveau `src/lib/seed-identity.ts`, modifié `prisma/seed/data.ts`                                                                                                                                                                                                                         | Partage de l’algorithme d’UUID déjà utilisé par le seed                                                                                      |
| Modifiés `src/features/meetings/{meetings-client,meeting-calendar,meeting-details,meeting-form}.tsx`                                                                                                                                                                                      | Liste, calendrier, formulaire, fiche et commandes reliés à PostgreSQL                                                                        |
| Modifiés `src/app/[lang]/(dashboard-layout)/{meetings,agenda}/page.tsx`, `src/features/agenda/agenda-client.tsx`                                                                                                                                                                          | Accès à la fiche par UUID, anciens liens du seed reconnus, affichage contextuel de l’agenda                                                  |
| Modifiés `src/features/dashboard/{dashboard-data.ts,dashboard-overview.tsx}`                                                                                                                                                                                                              | Compteur et aperçu des prochaines réunions visibles                                                                                          |
| Modifiés `src/features/notifications/notifications-client.tsx`, `src/features/audit/audit-client.tsx`                                                                                                                                                                                     | Distinction entre projections persistées et écrans encore en démonstration                                                                   |
| Modifiés `src/features/ui-text.ts`, `src/components/auth/api-feedback.tsx`, `src/components/committee-ui/committee-shell.tsx`                                                                                                                                                             | Traductions FR/EN/AR, erreur 422 avec les noms, fin des messages simulés sur les parcours connectés                                          |
| Modifiés `backend/modules/meetings/{meetings.dto,meetings.repository,meetings.service}.ts`, `backend/modules/agenda/agenda.service.ts`                                                                                                                                                    | Visibilité alignée, mandats et représentation, retrait des votes ouverts, ciblage des avis, cohérence pagination et revalidation de l’acteur |
| Routes modifiées `src/app/api/v1/meetings/route.ts`, `meetings/[id]/route.ts` et sous-routes `agenda`, `agenda/order`, `agenda-proposals`, `attendance`, `cancel`, `close`, `invitations`, `participants`, `start`, plus `agenda-proposals/{route.ts,[id]/route.ts,[id]/review/route.ts}` | Signatures de handlers compatibles avec le build Next.js et réutilisation du wrapper serveur                                                 |
| Nouveau `qa/meetings-api.test.ts`, modifiés `qa/e2e/committee.spec.ts`, `backend/tests/meetings.test.ts`                                                                                                                                                                                  | Contrats API, cycle navigateur, droits, audit et persistance SQL                                                                             |
| Nouveau `docs/integration/Integration_Frontend_Backend_Meetings.md`                                                                                                                                                                                                                       | Inventaire, démarrage et recette                                                                                                             |

Aucun fichier supprimé. Les mutations locales n’alimentent plus les écrans Réunions. Les fixtures restent utilisées par le seed et les parcours de démonstration qui les référencent. Seuls `r1`, `r2` et `r3` disposent d’une correspondance démontrable avec la base du seed. La même autorisation serveur s’applique après redirection. Un autre identifiant court reçoit une explication à l’écran.

## D. Fonctionnement après intégration

1. Ouvrir **Réunions** pour consulter la liste ou le calendrier, rechercher par titre, lieu ou description et filtrer par statut. L’URL inclut l’UUID lorsque la fiche est ouverte.
2. Avec le secrétariat, remplir **Nouvelle réunion**, puis **Participants**. Choisir les titulaires et suppléants du jour. Une modification de date et de composition est envoyée dans le même PATCH. Le formulaire utilise PUT lorsque seule la composition a changé.
3. Ouvrir la fiche et **Envoyer les convocations**. Les participants disposant d’un compte actif retrouvent l’avis dans **Notifications → Convocations et avis des réunions**.
4. Ouvrir **Ordre du jour → Ouvrir l’ordre du jour** pour préparer la séance. Le président valide, rejette et réordonne. Les propositions rejetées peuvent être corrigées par leur auteur et conservent leur statut.
5. Avec la présidence, démarrer, puis renseigner les présences seul ou avec le secrétariat. Les cartes identifient les représentants des sièges. La clôture est bloquée tant qu’un scrutin réel est ouvert.
6. Les réponses de mutation rafraîchissent la fiche et invalident la liste, le calendrier ou l’agenda concerné. Le tableau de bord et les avis relisent leurs projections à l’ouverture. Les données métier proviennent de PostgreSQL entre sessions. Les écrans prévoient chargement, état vide, retour d’erreur, confirmation et désactivation des commandes pendant l’envoi.

| Réponse HTTP               | Comportement                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 400                        | Paramètre, UUID, corps, horaire ou option invalide, dont une présence qui vise un participant d’une autre réunion |
| 401                        | Contrôle de session partagé puis parcours de reconnexion                                                          |
| 403                        | Écriture interdite par le rôle ou origine refusée                                                                 |
| 404                        | Réunion ou proposition inconnue ou inaccessible                                                                   |
| 409                        | Exigence de démarrage, état incompatible, point déjà traité ou scrutin ouvert                                     |
| 422                        | Participant sans mandat applicable à la date. Le formulaire affiche les noms concernés                            |
| 500 ou réseau indisponible | État d’erreur et référence si reçue. Les lectures disposent d’une relance                                         |

## E. Démarrage et tests

Prérequis Node.js 22+, pnpm 10.8.1, Docker Compose et PostgreSQL 18.7. À la racine, créer `.env` si besoin et renseigner les valeurs privées définies dans [le guide d’installation](../setup.md). `DATABASE_URL` et `APP_ORIGIN` sont utilisés par le serveur. `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` et `POSTGRES_PORT` configurent Compose. `SEED_DEMO_PASSWORD` sert au seed et aux tests navigateur. `TEST_DATABASE_URL` désigne un serveur ou une base de contrôle isolés. `TEST_DATABASE_SERVER_PORT=5432` indique le port interne du serveur PostgreSQL si le port publié diffère. `QA_URL` désigne un serveur Next déjà lancé pour Playwright.

```powershell
pnpm.cmd install --frozen-lockfile
if (-not (Test-Path -LiteralPath .env)) {
  Copy-Item -LiteralPath .env.example -Destination .env
}
# Renseigner .env avant de continuer.
docker compose up -d --wait db
pnpm.cmd db:migrate:deploy
pnpm.cmd db:generate
pnpm.cmd db:migrate:status
pnpm.cmd dev
```

Accès par défaut à `http://localhost:3000/fr/meetings`. L’origine doit correspondre exactement à celle du navigateur. Les sept migrations versionnées suffisent. Pour initialiser les données de démonstration sur une base de recette migrée et vierge, exécuter `pnpm.cmd db:seed`. Les comptes de recette sont `secretaire@comite.test` (Lina Amrane), `president@comite.test` (Karim Haddad), `membre@comite.test` (Nadia Bouzid), `sara@comite.test` (Sara Bensaïd, suppléante du siège 03), `yanis@comite.test` (Yanis Aït Ali), `archives@comite.test` et `admin@comite.test`. Utiliser la valeur reçue localement pour `SEED_DEMO_PASSWORD`.

```powershell
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd build
pnpm.cmd test:backend
pnpm.cmd db:test
pnpm.cmd exec tsx --test qa/auth.test.ts qa/frontend.test.ts qa/committee-api.test.ts qa/accounts-profile-api.test.ts qa/meetings-api.test.ts
pnpm.cmd exec playwright install chromium
pnpm.cmd test:e2e
```

Avant les tests backend et BDD, définir `TEST_DATABASE_URL` vers la base de contrôle dédiée, utilisée pour créer des bases éphémères séparées. Avant Playwright, définir `DATABASE_URL` vers une autre base de recette migrée et peuplée, `SEED_DEMO_PASSWORD` vers sa valeur privée, et lancer la suite. Par défaut, Playwright lance Next sur le port 3100 et fixe son origine. Pour tester le build, démarrer `pnpm.cmd start --hostname 127.0.0.1 --port 3100` avec `APP_ORIGIN=http://127.0.0.1:3100`, puis définir `QA_URL=http://127.0.0.1:3100` dans le terminal des tests. Le démarrage de l’application utilise la base configurée par le processus.

## F. Checklist de recette manuelle

Utiliser une base de recette, deux sessions de navigateur distinctes si deux rôles interviennent, et la langue française sauf mention. Les identifiants ci-dessous correspondent aux libellés de recette. Ajouter un suffixe de date ou de passage si les scénarios sont rejoués. Pour relever l’UUID, copier la valeur de `meeting` dans l’URL de la fiche. Pour le contrôle SQL, passer par un client connecté à la seule base de recette. Conserver les fixtures durant la recette, puis abandonner la base de recette dédiée à la fin. Pour nettoyer une réunion encore planifiée, utiliser **Annuler la réunion**. Une réunion clôturée est conservée pour l’historique.

- [ ] **MEETING-01 Liste et recherche**

  - Préparation et rôle — Seed, secrétaire
  - Étapes — Ouvrir **Réunions**. Rechercher un titre du seed, puis `xyz-introuvable`. Effacer et choisir **Clôturée** dans le filtre de statut
  - Résultat à vérifier — Les résultats concordent avec les lignes de `meetings`, la recherche impossible affiche l’état vide et le filtre ne renvoie que `CLOSED`

- [ ] **MEETING-02 Calendrier et lien historique**

  - Préparation et rôle — Seed, secrétaire
  - Étapes — Basculer **Calendrier**, changer de mois, sélectionner une réunion. Ouvrir ensuite `/fr/meetings?meeting=r2`, puis `/fr/meetings?meeting=r999`
  - Résultat à vérifier — La date et l’heure concordent avec la liste. `r2` résout l’UUID du seed, `r999` indique l’absence de correspondance

- [ ] **MEETING-03 Planification**

  - Préparation et rôle — Seed, secrétaire
  - Étapes — **Nouvelle réunion**. Saisir `QA Cycle`, `10/02/2027`, `09:00`, `10:30`, `Salle QA`, description `Atelier recette`. Dans **Participants**, cocher Nadia Bouzid et Sara Bensaïd. Enregistrer
  - Résultat à vérifier — Fiche et liste actualisées, deux lignes dans `meeting_participants` avec les mandats attendus et réunion `PLANNED`. Conserver pour 04 à 18

- [ ] **MEETING-04 Validation formulaire**

  - Préparation et rôle — Secrétaire, fiche 03
  - Étapes — **Modifier**. Fixer la fin à `08:00` avec début `09:00`, puis tenter l’enregistrement. Corriger à `11:00`, remplacer le lieu par `Salle QA 2` et enregistrer
  - Résultat à vérifier — La première saisie est bloquée. La seconde persiste les nouveaux horaire et lieu, avec les mêmes participants

- [ ] **MEETING-05 Éligibilité et bornes**

  - Préparation et rôle — Seed, secrétaire
  - Étapes — Ouvrir **Nouvelle réunion → Participants** pour le `30/06/2026`, puis le `01/07/2026`. Pour tester une incompatibilité, cocher Fares Mezi à la première date, puis passer à la seconde sans le retirer
  - Résultat à vérifier — Fares est proposé à sa borne de fin, puis disparaît des choix éligibles. Si encore sélectionné, le formulaire permet de le retirer et signale le conflit serveur 422 lors d’une tentative d’enregistrement

- [ ] **MEETING-06 Convocations et renvoi**

  - Préparation et rôle — Fiche 03, secrétaire, puis Nadia et Yanis
  - Étapes — Envoyer et confirmer la convocation. Vérifier le centre d’avis de Nadia et celui de Yanis. Renvoi volontaire par le secrétaire
  - Résultat à vérifier — Avis personnel lié à l’UUID pour Nadia et Sara seulement, horodatage et audit. Un renvoi volontaire produit un nouvel avis

- [ ] **MEETING-07 Replanification et participants**

  - Préparation et rôle — Fiche 03 convoquée, secrétaire
  - Étapes — **Modifier → Participants**. Retirer Sara, ajouter Yanis, enregistrer. Modifier ensuite date au `11/02/2027` et lieu `Salle QA 3`, puis rétablir date et groupe Nadia/Sara pour la suite
  - Résultat à vérifier — Composition réelle remplacée. Les avis de changement vont à l’union des groupes à chaque modification significative. Contrôler les destinataires de `notifications`

- [ ] **MEETING-08 Libre lecture des propositions**

  - Préparation et rôle — Fiche 03, Nadia et Sara invitées, archiviste non invité
  - Étapes — Nadia ouvre la fiche et **Ordre du jour**, propose `Travaux QA`, description `Évaluation des livrables`. Sara ouvre le même lien. L’archiviste essaie le lien avant clôture
  - Résultat à vérifier — Sara voit le point proposé et l’auteur, sans commande de modification. L’archiviste reçoit 404. SQL donne `PROPOSED` rattaché à l’UUID

- [ ] **MEETING-09 Rejet et modification du contenu**

  - Préparation et rôle — Point du 08, président puis Nadia
  - Étapes — En présidence, cliquer **Rejeter**, saisir `Ajouter un calendrier`. Avec Nadia, lire le motif, modifier la description en `Livrables et calendrier de février`
  - Résultat à vérifier — Le rejet et son motif sont enregistrés. La correction de l’auteur conserve le statut rejeté

- [ ] **MEETING-10 Retrait, validation et permutation**

  - Préparation et rôle — Fiche 03, Nadia puis président
  - Étapes — Nadia crée `Point à retirer` et le retire. Elle crée `Point QA bis`. Le président valide `Travaux QA` et `Point QA bis`, puis clique **Monter** sur le second dans l’ordre validé
  - Résultat à vérifier — Le point retiré disparaît des listes. Les deux points validés portent les positions 1 et 2 dans `agenda_proposals` selon l’ordre choisi

- [ ] **MEETING-11 Démarrage refusé sans prérequis**

  - Préparation et rôle — Secrétaire crée `QA Sans agenda` aux mêmes date, horaires et lieu que 03, avec Nadia uniquement. Président
  - Étapes — Ouvrir la nouvelle fiche, cliquer **Démarrer la réunion**, confirmer
  - Résultat à vérifier — Message indiquant le point approuvé manquant, réponse 409, statut `PLANNED`. Annuler avec le secrétaire après la recette

- [ ] **MEETING-12 Démarrage nominal**

  - Préparation et rôle — Fiche 03 et points validés, président puis secrétaire
  - Étapes — Confirmer **Démarrer la réunion**. Avec le secrétaire, rouvrir la fiche et l’agenda
  - Résultat à vérifier — `IN_PROGRESS` et `started_at` persistés. Les commandes de planification, de composition et de préparation d’agenda disparaissent

- [ ] **MEETING-13 Présences et représentation**

  - Préparation et rôle — Fiche 03 en cours, secrétaire
  - Étapes — **Participants → Marquer tous présents**. Repérer Nadia et Sara, cliquer **Absent** pour Nadia, puis **Non renseigné**
  - Résultat à vérifier — Nadia représente d’abord le siège 03, puis Sara. Les compteurs suivent les trois états et le dernier état de Nadia est NULL en SQL

- [ ] **MEETING-14 Scrutin ouvert et perte de représentation**

  - Préparation et rôle — Fiche en cours, jeu de recette préparé avec un scrutin ouvert PostgreSQL et un vote de Nadia, président
  - Étapes — Ouvrir la fiche, vérifier **Clôturer la réunion**, puis marquer Nadia absente depuis **Participants**
  - Résultat à vérifier — La clôture est bloquée tant que le scrutin est ouvert. Le vote ouvert de Nadia est retiré et les votes d’un autre scrutin clos restent intacts. Scénario automatisé via backend pour la préparation du scrutin

- [ ] **MEETING-15 Clôture et consultation archives**

  - Préparation et rôle — Fiche 03 en cours sans scrutin ouvert, président puis archiviste
  - Étapes — Confirmer **Clôturer la réunion**. Recharger, puis ouvrir l’UUID avec l’archiviste
  - Résultat à vérifier — `CLOSED` et `closed_at` persistés. Présences et agenda sont consultables, lecture officielle possible pour l’archiviste. La fiche indique l’état du raccordement du PV

- [ ] **MEETING-16 Annulation et ciblage**

  - Préparation et rôle — Secrétaire. Créer `QA Annulation` le `12/02/2027`, `10:00–11:00`, `Salle QA`, avec Nadia
  - Étapes — Convoquer Nadia, la retirer et ajouter Yanis sans renvoyer de convocation. Cliquer **Annuler la réunion** et confirmer. Vérifier les deux centres d’avis
  - Résultat à vérifier — L’historique de réunion reste. Nadia reçoit l’annulation, Yanis n’en reçoit pas. Événement `MEETING_CANCELLED` dans `audit_events`

- [ ] **MEETING-17 Permissions à l’écran**

  - Préparation et rôle — Tous comptes, utiliser la réunion planifiée 11 puis la clôturée 03
  - Étapes — Comparer les deux fiches avec secrétaire, président, archives, administrateur, Nadia, Sara et Yanis selon leur invitation
  - Résultat à vérifier — Les actions et la lecture suivent la matrice. Un membre non invité ne retrouve pas la réunion avec son UUID ni dans les listes

- [ ] **MEETING-18 Session et autorisation directe**

  - Préparation et rôle — Deux sessions, Nadia puis navigateur privé sans connexion
  - Étapes — Sur une réunion planifiée où Nadia est invitée, utiliser la console pour appeler `fetch('/api/v1/meetings/UUID/start', {method:'POST'})` en substituant l’UUID. Déconnecter, puis ouvrir `/api/v1/meetings/UUID`
  - Résultat à vérifier — 403 pour l’écriture d’un membre et 401 sans session. L’état PostgreSQL reste planifié

- [ ] **MEETING-19 Réseau, reprises et double clic**

  - Préparation et rôle — Secrétaire, DevTools onglet Network
  - Étapes — Activer **Slow 3G**, ouvrir **Réunions**, puis choisir **Offline**, recharger la lecture dans la page et rétablir **Online** pour **Réessayer**. Créer ensuite un brouillon `QA Réseau` par un double clic d’enregistrement
  - Résultat à vérifier — Chargement et erreur visibles. Relance après restauration. Une seule réunion créée, aucun succès local en cas d’échec

- [ ] **MEETING-20 Persistance intersessions**

  - Préparation et rôle — Secrétaire, deuxième navigateur président
  - Étapes — Créer `QA Persistance`, puis modifier le titre en `QA Persistance 2`. Recharger le premier navigateur et retrouver la réunion dans le second
  - Résultat à vérifier — Même UUID, aucun doublon, modifications visibles dans les deux navigateurs et en SQL

- [ ] **MEETING-21 Concurrence de transitions**

  - Préparation et rôle — Réunion prête en cours, deux sessions président
  - Étapes — Ouvrir la même fiche dans les deux sessions. Confirmer la clôture dans les deux à quelques secondes d’intervalle sans recharger entre elles
  - Résultat à vérifier — Une transition et un événement d’audit. La seconde demande reçoit un conflit et la relecture montre `CLOSED`

- [ ] **MEETING-22 Traductions et responsive**

  - Préparation et rôle — Secrétaire et président, mobile et tablette
  - Étapes — Ouvrir `/en/meetings` puis `/ar/meetings`. Tester liste, calendrier, formulaire, onglets et agenda. Revenir sur la même réunion
  - Résultat à vérifier — RTL sur la page arabe, commandes lisibles, pas de débordement horizontal, dates et heures stables

- [ ] **MEETING-23 Tableau de bord et avis**

  - Préparation et rôle — Réunion future avec invitation, secrétaire puis destinataire
  - Étapes — Sur le tableau de bord, cliquer une prochaine réunion réelle. Sur **Notifications**, cliquer le lien de convocation. Modifier sa date avec le secrétaire et rouvrir les deux écrans
  - Résultat à vérifier — Les liens ouvrent le même UUID, la date et l’avis de changement sont relus selon les droits propres à chaque compte

- [ ] **MEETING-24 Non-régression transverse**

  - Préparation et rôle — Secrétaire, président et administrateur selon le module
  - Étapes — Se connecter, actualiser le profil, ouvrir **Membres**, changer la date de consultation d’un siège, puis visiter **Ordre du jour**, **Décisions et actions**, **Votes**, **Documents et PV**, **Notifications**, **Audit**. Se déconnecter
  - Résultat à vérifier — Les parcours existants chargent, les sections de démonstration restent identifiables, les liens courts du seed peuvent ouvrir la vraie fiche. Aucun état d’un compte précédent dans les données réelles

- [ ] **MEETING-25 Convocation sans destinataire**

  - Préparation et rôle — Secrétaire, créer `QA Sans invitation` le `12/02/2027` de `12:00` à `13:00`, `Salle QA`, laisser les participants vides
  - Étapes — Dans la fiche, confirmer **Envoyer les convocations**, puis annuler la réunion et confirmer
  - Résultat à vérifier — 409 pour l’envoi, aucun `invitations_sent_at` ni avis SQL. L’annulation réussit et n’envoie aucun avis

- [ ] **MEETING-26 Champs et filtre API**

  - Préparation et rôle — Secrétaire connecté, puis président
  - Étapes — Dans la barre d’adresse, ouvrir `/api/v1/meetings?from=2027-02-11&to=2027-02-10`, puis `/api/v1/meetings?page=1&page=2`. Sur `QA Sans agenda` encore planifiée, ouvrir l’agenda et tenter de rejeter un point proposé avec un motif composé d’espaces
  - Résultat à vérifier — 400 pour les deux lectures. Le rejet vide est bloqué et le statut ne change pas

- [ ] **MEETING-27 Proposition approuvée et propriété**

  - Préparation et rôle — Fiche planifiée, point proposé par le secrétaire, président et Nadia invitée
  - Étapes — Avec Nadia, vérifier que le point du secrétaire est visible sans boutons **Modifier** et **Retirer**. Valider avec le président. Avec le secrétaire, revenir sur la proposition
  - Résultat à vérifier — L’auteur ne peut plus modifier ou retirer son point validé. Aucun nouvel audit de mutation pour les actions indisponibles

- [ ] **MEETING-28 Erreur serveur et restauration**
  - Préparation et rôle — App et PostgreSQL de recette sur des processus distincts, secrétaire
  - Étapes — Ouvrir **Réunions**, arrêter uniquement le PostgreSQL de recette, modifier la recherche pour déclencher une lecture, puis redémarrer ce PostgreSQL et cliquer **Réessayer**
  - Résultat à vérifier — Erreur visible sans liste de secours. La liste réapparaît lors de la reprise et les données persistent

Contrôles SQL en lecture seule pour relever les écritures de recette.

```sql
SELECT id, title, status, meeting_date, start_time, end_time, started_at, closed_at
FROM meetings
WHERE title LIKE 'QA %';

SELECT mp.meeting_id, m.full_name, mp.mandate_id, mp.attendance
FROM meeting_participants mp
JOIN members m ON m.id = mp.member_id
JOIN meetings r ON r.id = mp.meeting_id
WHERE r.title LIKE 'QA %';

SELECT entity_id, operation
FROM audit_events
WHERE entity_id IN (SELECT id FROM meetings WHERE title LIKE 'QA %');

SELECT n.kind, n.target_id, a.email
FROM notifications n
JOIN accounts a ON a.id = n.recipient_account_id
WHERE n.target_id IN (SELECT id FROM meetings WHERE title LIKE 'QA %');
```

## G. Résultats automatisés

| Vérification                                                                                                                                    | Résultat                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm.cmd lint`                                                                                                                                 | Aucune erreur ni alerte ESLint                                                                                                                                             |
| `pnpm.cmd typecheck`                                                                                                                            | Réussi                                                                                                                                                                     |
| `pnpm.cmd test:backend`                                                                                                                         | 115 réussis, 0 échoué, dont visibilité agenda, annulation ciblée, retrait des votes ouverts et régressions comité et authentification                                      |
| `pnpm.cmd db:test`                                                                                                                              | 27 réussis, 0 échoué. Isolation, migrations, seed, intégrité, historique et concurrence                                                                                    |
| `pnpm.cmd exec tsx --test qa/auth.test.ts qa/frontend.test.ts qa/committee-api.test.ts qa/accounts-profile-api.test.ts qa/meetings-api.test.ts` | 12 réussis, 0 échoué. Contrats clients et invariants de la démonstration                                                                                                   |
| `pnpm.cmd build`                                                                                                                                | Réussi, routes Next.js et types vérifiés                                                                                                                                   |
| `pnpm.cmd test:e2e`                                                                                                                             | 66 réussis, 0 échoué en 4 min 30. 22 scénarios exécutés sur chacun des trois formats Chromium, sur le build de production et une base PostgreSQL isolée                    |
| Vérification Playwright complémentaire sous `node`                                                                                              | 2 parcours réussis. En anglais et en arabe RTL, titre localisé, réponse 200 du calendrier et formulaire à 390 px                                                           |
| `psql` en lecture seule sur la base de recette Playwright                                                                                       | Réunions `CLOSED` et `CANCELLED`, feuille de présence, points `APPROVED`, convocations, annulations ciblées et événements d’audit retrouvés après écriture depuis Chromium |

Lors du premier passage ciblé, un doublon du badge d’annulation provoquait une ambiguïté. Le doublon a été retiré et le test contrôle le statut de la fiche après rechargement. Les trois formats passent ce scénario dans la suite finale. Le serveur a émis un avertissement de dépréciation du pilote `pg` lors de la recette. Les vérifications automatisées demandées ont été exécutées. Les cases de la recette manuelle restent à valider depuis un navigateur.

## H. Limites et arbitrages

| État                                 | Périmètre                                                                                                                                                             | Suite liée au module concerné                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Intégré                              | Liste et calendrier, consultation, planification, modification atomique, invitations, annulation, démarrage, clôture, présences, représentation, agenda de la réunion | Les écritures et autorisations sont appliquées dans l’API                                                                                                                                                                                                                                                                                            |
| Partiel                              | Avis de réunion, tableau de bord et audit                                                                                                                             | Les avis personnels persistés s’affichent en lecture seule. Le compteur de la barre de navigation et la lecture, l’archivage et les rappels du simulateur restent locaux. Le bandeau dashboard lit PostgreSQL, les autres widgets restent associés à leur module. Les événements de réunion sont persistés et l’écran Audit demeure en démonstration |
| Non couvert par les routes intégrées | Décisions et actions pendant la séance, ouverture et lecture des scrutins réels, pièces jointes d’agenda, Documents/PV, rédaction et signature                        | Les modules respectifs doivent fournir leurs parcours connectés. Les verrous d’un scrutin réel et le retrait des votes ouverts sont appliqués dans Réunions                                                                                                                                                                                          |
| Arbitrage                            | Réexamen direct d’un point déjà validé ou rejeté. Éventuel avis après changement du titre ou de la description seulement                                              | Formaliser ces transitions ou élargir les causes de replanification avant de rétablir ces commandes                                                                                                                                                                                                                                                  |
| Compatibilité temporaire             | Routes non contextualisées et données de démonstration nécessaires aux autres modules                                                                                 | Aucun appariement par titre. Seuls les UUID exacts du seed sont résolus depuis les anciens liens                                                                                                                                                                                                                                                     |
