# Intégration frontend-backend de l’agenda

## A. État initial et écarts

L’entrée **Ordres du jour** affichait le store de démonstration. Depuis la fiche d’une réunion réelle, un second écran connectait déjà l’ordre officiel et les principales écritures. Ce second écran ne proposait ni sélection de réunion, ni recherche ou filtres, ni fiche de proposition. Le backend livrait les huit opérations métier d’agenda sur PostgreSQL, les contrôles de la matrice, la traçabilité et les notifications.

Sources confrontées [livrable Agenda](../backend/AGENDA_ORDRE_DU_JOUR_BACKEND.md), [spécification semaine 01](../backend/SPEC_BACKEND_ORDRE_DU_JOUR.md), [matrice des permissions](../ROLES_ET_PERMISSIONS.md), [règles d’intégrité](../database/REGLES_INTEGRITE.md), [intégration Réunions](Integration_Frontend_Backend_Meetings.md), services et tests de l’agenda, ainsi que le store et les formulaires historiques.

- La page de démonstration ne filtrait pas les points par visibilité de la réunion ni par capacité de lecture. L’écran connecté applique le périmètre des Réunions et les capacités `agenda.*`.
- Le livrable résume la lecture par « participants invités ». La règle commune des Réunions donne accès à toutes les réunions au président et au secrétaire, aux réunions où ils participent aux membres et à l’administrateur lié, et aussi aux réunions clôturées ou avec PV signé à l’archiviste. Aucune capacité n’est ajoutée.
- Le livrable résume l’édition et le retrait avec une même condition d’absence de référence. MET-08 exige cette condition pour le retrait. Une référence bloque le retrait et une modification de contenu reste possible pour l’auteur d’un point proposé ou rejeté.
- Le prototype permettait de resoumettre un rejet ou de faire réexaminer un point validé ou rejeté. La spécification réserve ces transitions à un arbitrage. Une édition conserve `REJECTED`, son motif et son historique. Le président statue sur `PROPOSED` uniquement.
- Le prototype conservait des fichiers dans la session du navigateur. Prisma et le DTO exposent les métadonnées des pièces autorisées. Le transfert et le téléchargement attendent le stockage privé et les endpoints de fichiers.
- Les limites de longueur suivent les DTO. Le titre est limité à 250 caractères, la description à 10 000 et le motif à 2 000. Les plafonds du formulaire de démonstration étaient respectivement de 150, 1 800 et 600. Le serveur exige toujours un titre et un motif de rejet non vides après retrait des espaces.
- La recherche du prototype incluait l’auteur. Elle est conservée sur PostgreSQL. La liste paginée utilise le tri stable par date de création puis UUID du contrat. Les rangs de l’ordre officiel sont affichés comme des positions à partir de 1, y compris pour les anciennes fixtures dont le premier `sortOrder` vaut 0.

## B. Endpoints et architecture

Les appels utilisent `src/lib/api/client.ts`, ses enveloppes `data` et `page`, le cookie existant et `useApiQuery`. Les signatures importent les types des DTO serveur. Le filtrage est effectué par l’API pour les listes paginées. La recherche dans l’ordre officiel filtre la projection complète déjà reçue, sans renvoyer un sous-ensemble au réordonnancement.

| Route relative à `/api/v1`                              | Utilisation                                                                  |
| ------------------------------------------------------- | ---------------------------------------------------------------------------- |
| GET `/meetings?page=…`                                  | Sélecteur paginé des réunions accessibles                                    |
| GET `/meetings/{id}`                                    | État, informations et compteurs des points accessibles                       |
| GET `/meetings/{id}/agenda`                             | Ordre officiel complet trié par rang                                         |
| GET `/agenda-proposals?meetingId=…&status=…&q=…&page=…` | Propositions paginées, recherche sur le titre, la description et l’auteur    |
| GET `/agenda-proposals/{id}`                            | Fiche détaillée et ouverture d’un lien direct selon le périmètre de l’acteur |
| POST `/meetings/{id}/agenda-proposals`                  | Création avec titre et description facultative                               |
| PATCH `/agenda-proposals/{id}`                          | Modification du titre et de la description                                   |
| DELETE `/agenda-proposals/{id}`                         | Retrait autorisé, réponse 204                                                |
| POST `/agenda-proposals/{id}/review`                    | `APPROVED`, ou `REJECTED` avec `reviewNote`                                  |
| PUT `/meetings/{id}/agenda/order`                       | Liste intégrale et ordonnée des UUID approuvés                               |
| GET `/agenda-proposals/inbox?page=…`                    | Avis d’agenda du compte connecté, hors avis archivés ou supprimés            |

L’URL `/{lang}/agenda?meeting={uuid}` ouvre la même page depuis le menu et la fiche Réunions. Le paramètre `proposal={uuid}` ouvre une fiche, y compris depuis les avis d’agenda. Les anciens identifiants de fixtures importées sont convertis avec le même calcul que le seed. Les routes serveur revérifient les droits après conversion. Le navigateur n’établit aucune correspondance d’après le titre.

Le détail Réunions continue de lire la source `agenda_proposals`. Les modules statiques qui référencent encore les clés historiques gardent leurs fixtures. L’agenda connecté ne lit ni n’écrit leurs données locales. Les avis sont enregistrés par les transactions métier et affichés en lecture seule dans le centre de notifications. La lecture, l’archivage, les rappels et le compteur de la barre de navigation relèvent encore du module Notifications.

## C. Permissions et transitions

« Accessible » désigne la visibilité serveur de la réunion. Toutes les commandes d’écriture exigent un compte actif rattaché à un membre et une réunion `PLANNED`. Titulaire et suppléant ont le même rôle `MEMBER`. La représentation d’un siège concerne les scrutins.

| Rôle           | Réunions accessibles                            | Ordre officiel | Propositions proposées et rejetées | Créer | Modifier ou retirer            | Valider, rejeter, ordonner |
| -------------- | ----------------------------------------------- | -------------- | ---------------------------------- | ----- | ------------------------------ | -------------------------- |
| Président      | Toutes                                          | Oui            | Toutes dans son périmètre          | Oui   | Ses propres points non validés | Oui                        |
| Secrétaire     | Toutes                                          | Oui            | Toutes dans son périmètre          | Oui   | Ses propres points non validés | —                          |
| Titulaire      | Participations                                  | Oui            | Toutes dans son périmètre          | Oui   | Ses propres points non validés | —                          |
| Suppléant      | Participations                                  | Oui            | Toutes dans son périmètre          | Oui   | Ses propres points non validés | —                          |
| Archiviste     | Participations et réunions clôturées / PV signé | Oui            | —                                  | —     | —                              | —                          |
| Administrateur | Participations si lié à un membre               | Oui            | —                                  | —     | —                              | —                          |

| Action ou état                                       | Contrôle côté interface                                                         | Garantie côté serveur                                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Lecture et recherche                                 | Sélecteur de réunions visibles, filtres par capacité, détail chargé avec l’UUID | `agenda.readValidated`, `agenda.readProposals` et filtre commun des réunions. Hors périmètre, 404                     |
| Soumission → `PROPOSED`                              | Bouton réservé à `agenda.propose` et contrôle du titre                          | Identité de l’auteur et état déterminés par le serveur                                                                |
| Édition `PROPOSED` ou `REJECTED`                     | Bouton pour l’auteur en phase planifiée. Texte d’aide sur le statut rejeté      | L’API vérifie l’auteur et conserve statut, motif et relecteur                                                         |
| Retrait `PROPOSED` ou `REJECTED`                     | Confirmation et masquage du bouton si une référence est signalée à l’auteur     | Refus 409 pour une décision, un fichier ou un conflit de clé étrangère. Audit et historique préservés                 |
| Revue `PROPOSED` → `APPROVED` ou `REJECTED`          | Boutons pour la présidence et motif non vide au rejet                           | Attribution du rang ou enregistrement du motif, du relecteur et de la date, audit et avis atomiques                   |
| Réordonnancement `APPROVED`                          | Flèches selon la position réelle dans la liste entière                          | Permutation de tous les UUID validés, sous verrou commun                                                              |
| Réunion en cours, clôturée, avec PV signé ou annulée | Agenda en lecture seule                                                         | Écritures bloquées, y compris par appel API direct, avec `409 AGENDA_LOCKED` quand l’opération est applicable au rôle |
| Revue répétée et rang périmé                         | Affichage de l’erreur et relecture après le conflit                             | `AGENDA_ALREADY_REVIEWED` ou `AGENDA_ORDER_CONFLICT`                                                                  |

Les réponses 400 couvrent notamment les UUID invalides, les champs inconnus, les filtres répétés et les données vides. La session est vérifiée pour 401 et les capacités, l’identité d’auteur et l’origine pour 403. Un 404 n’accorde aucun renseignement sur le point hors périmètre. Le contrôle du rôle et la décision d’écriture appartiennent à l’API. Une mise à jour réussie recharge les projections sans actualisation manuelle.

## D. Fichiers

| Changement                               | Fichiers et rôle                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page et composants                       | `src/app/[lang]/(dashboard-layout)/agenda/page.tsx`, `src/features/agenda/{agenda-client,agenda-details,agenda-form}.tsx` et nouveau `src/features/agenda/meeting-agenda.tsx`. Navigation, filtres, rangs, modales et actions connectés                                                                                      |
| Service client                           | `src/lib/api/meeting-agenda.ts`. Filtres, fiche et boîte d’avis, en plus des écritures existantes                                                                                                                                                                                                                            |
| Backend                                  | `backend/modules/agenda/{agenda.dto,agenda.repository,agenda.service}.ts`, `src/app/api/v1/agenda-proposals/route.ts` et nouvelle route `inbox/route.ts`. Lecture cohérente sous transaction, pagination bornée, recherche d’auteur, référence bloquante projetée au seul auteur autorisé et avis du destinataire uniquement |
| Notifications et traductions             | `src/features/notifications/notifications-client.tsx`, `meeting-notices.tsx` généralisé en `personal-notices.tsx`, `src/features/ui-text.ts`. Avis d’agenda et parcours français, anglais et arabe                                                                                                                           |
| Simulations abandonnées dans l’interface | Suppression de `src/features/meetings/meeting-agenda.tsx` et `src/features/agenda/utils.ts`. Le premier écran est remplacé par le même parcours Agenda et les utilitaires locaux deviennent inutiles. `agenda/types.ts` conserve les modèles requis par les modules toujours statiques                                       |
| Validation                               | `backend/tests/agenda.test.ts`, `qa/meetings-api.test.ts` et `qa/e2e/committee.spec.ts`                                                                                                                                                                                                                                      |
| Documentation                            | `docs/integration/Integration_Frontend_Backend_Agenda.md` et renvoi dans `Integration_Frontend_Backend_Meetings.md`                                                                                                                                                                                                          |

Le schéma et les migrations existants suffisent. Les notifications et l’audit métier conservent les mêmes règles transactionnelles.

## E. Démarrage et commandes de validation

Utiliser Node.js 22+, pnpm 10 et Docker Compose. Renseigner `DATABASE_URL`, `APP_ORIGIN` et les paramètres Compose à partir du modèle privé `.env.example`. Le mot de passe des comptes de recette vient de `SEED_DEMO_PASSWORD`. Voir le [guide d’installation](../setup.md).

```powershell
pnpm.cmd install --frozen-lockfile
if (-not (Test-Path -LiteralPath .env)) {
  Copy-Item -LiteralPath .env.example -Destination .env
}
docker compose up -d --wait db
pnpm.cmd db:migrate:deploy
pnpm.cmd db:generate
pnpm.cmd dev
```

Ouvrir `http://localhost:3000/fr/agenda`. Pour préparer des comptes de recette sur une base dédiée et migrée, lancer `pnpm.cmd db:seed` après configuration de son secret. Les comptes de recette sont `president@comite.test`, `secretaire@comite.test`, `membre@comite.test` (titulaire Nadia Bouzid), `sara@comite.test` (suppléante Sara Bensaïd), `yanis@comite.test`, `archives@comite.test` et `admin@comite.test`.

```powershell
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd build
pnpm.cmd exec tsx --test qa/auth.test.ts qa/frontend.test.ts qa/committee-api.test.ts qa/accounts-profile-api.test.ts qa/meetings-api.test.ts
pnpm.cmd test:backend
pnpm.cmd db:test
pnpm.cmd test:e2e
```

Définir `TEST_DATABASE_URL` pour les suites backend et BDD sur la base de contrôle isolée et `TEST_DATABASE_SERVER_PORT=5432` pour vérifier l’identité du serveur. Pour Playwright, pointer `DATABASE_URL` sur la base de recette migrée et peuplée. Pour tester le build, lancer le serveur avec `APP_ORIGIN=http://127.0.0.1:3100` et `pnpm.cmd start --hostname 127.0.0.1 --port 3100`, puis définir `QA_URL=http://127.0.0.1:3100` dans le terminal de Playwright.

## F. Checklist manuelle

Utiliser une base de recette. Avec le secrétaire, créer **QA Agenda** le **11/02/2027**, de **09:00** à **10:00**, **Salle QA**, avec **Nadia Bouzid** et **Sara Bensaïd**. Garder Yanis hors de la composition. Copier l’UUID depuis la fiche. Utiliser des fenêtres privées distinctes pour les changements de rôle et conserver les lignes pendant les vérifications. Créer des réunions séparées pour les scénarios d’annulation et de clôture.

- [ ] **AGENDA-01 — Menu et sélection.** Secrétaire. Ouvrir **Ordres du jour** dans le menu et choisir **QA Agenda**. Vérifier le titre, la date et l’UUID. Ouvrir son ordre du jour depuis **Réunions** et retrouver la même page et les mêmes données.
- [ ] **AGENDA-02 — Création sous identité réelle.** Secrétaire. Créer **Synthèse QA** avec **Budget des projets 2027**. Vérifier le point dans **À examiner**, son auteur et son UUID après rechargement. PostgreSQL contient `PROPOSED` et le membre du secrétaire comme auteur.
- [ ] **AGENDA-03 — Autorisation du titulaire invité.** Nadia. Sur **QA Agenda**, ouvrir la fiche du point du secrétaire. Vérifier l’auteur. Créer **Calendrier QA**, modifier son propre titre et confirmer le retrait d’un second point créé pour ce test. Les boutons de mutation du point du secrétaire et la revue sont absents.
- [ ] **AGENDA-04 — Autorisation de la suppléante invitée.** Sara. Lire **Synthèse QA** sans représenter le siège, créer **Questions QA**, puis éditer son point. La lecture et la proposition réussissent. Les actions sur les points des autres sont absentes.
- [ ] **AGENDA-05 — Membre hors périmètre.** Yanis. Rechercher **QA Agenda** dans le sélecteur, puis ouvrir ses URL de réunion et de proposition copiées. La réunion est absente du sélecteur et les appels directs renvoient 404.
- [ ] **AGENDA-06 — Secrétaire et revue interdite.** Secrétaire. Le point propre est modifiable et retirable avant validation. Aucun bouton **Valider**, **Rejeter** ou de réordonnancement. L’API de revue appelée avec cette session renvoie 403.
- [ ] **AGENDA-07 — Recherche et statut.** Secrétaire. Saisir **Budget**, puis **Amrane**, puis **absent-qa** dans la recherche. Basculer entre **À examiner**, **Rejetés**, **Tous les points** et **Ordre du jour validé**. Vérifier les résultats et l’état vide. Sur une réunion avec plus de 25 points visibles, vérifier **Suivant**, **Précédent** et le retour en page 1 après modification du filtre.
- [ ] **AGENDA-08 — Rejet motivé.** Président. Rejeter **Synthèse QA** avec trois espaces, puis avec **Ajouter le détail des postes**. Les espaces sont refusés. Le motif et le relecteur apparaissent dans le détail et en SQL pour le second envoi.
- [ ] **AGENDA-09 — Avis et modification d’un rejet.** Secrétaire. Ouvrir **Notifications → Avis d’ordre du jour → Voir la proposition**. Vérifier le motif après actualisation. Modifier le titre en **Synthèse QA corrigée**. Le point reste dans **Rejetés**, le motif et le relecteur restent visibles.
- [ ] **AGENDA-10 — Validation et ordre.** Président. Valider **Calendrier QA** et **Questions QA**, ouvrir **Ordre du jour validé**, monter le second point et recharger. L’ordre de la fiche Réunions est identique. Les rangs sont persistés.
- [ ] **AGENDA-11 — Titulaire et suppléant après validation.** Nadia et Sara. Les points approuvés deviennent consultables dans l’ordre officiel. Même l’auteur n’a plus de bouton **Modifier** ou **Retirer** sur un point validé.
- [ ] **AGENDA-12 — Retrait référencé.** Auteur d’un point non validé référencé par une décision ou une pièce jointe dans le jeu de recette. Ouvrir la liste et vérifier le message de retrait bloqué. Une demande directe renvoie 409. Les lignes liées restent présentes.
- [ ] **AGENDA-13 — Archiviste avant et après clôture.** Archiviste sans participation. Ouvrir **QA Agenda** avant clôture, puis faire démarrer et clôturer par le président et rouvrir. Avant clôture, 404. Après clôture, seuls les points validés sont accessibles. Un lien de point rejeté renvoie 404.
- [ ] **AGENDA-14 — Administrateur.** Avec le compte de seed sans membre, le sélecteur est vide. Pour une recette avec un administrateur lié à un membre participant, seuls les points validés des réunions dont il est participant sont visibles. Les écritures sont refusées dans les deux cas.
- [ ] **AGENDA-15 — Verrou au démarrage.** Président. Laisser deux navigateurs sur la réunion planifiée. Dans le premier, démarrer avec un point validé. Dans le second, tenter une revue devenue périmée. L’API renvoie 409 et l’interface redevient consultative. La feuille de présence suit ses propres permissions.
- [ ] **AGENDA-16 — Verrou après annulation.** Secrétaire puis président. Sur une réunion de recette contenant un point, annuler depuis Réunions. Revenir dans Agenda avec les deux rôles. Les lectures autorisées subsistent, toutes les commandes d’écriture sont figées.
- [ ] **AGENDA-17 — Liens, session et pièces.** Secrétaire. Ouvrir `/fr/agenda?meeting=r2`, vérifier la redirection UUID, puis suivre un lien vers un point retiré et un lien inconnu. Vérifier le 404. Dans une session déconnectée, l’API renvoie 401. Une fiche avec une pièce existante montre son nom, et le formulaire présente la limite du transfert.
- [ ] **AGENDA-18 — Écrans et langues.** Secrétaire. Ouvrir `/en/agenda` et `/ar/agenda` sur mobile. Utiliser le sélecteur, le formulaire, les filtres et la fiche. Contrôler le RTL et la lisibilité.
- [ ] **AGENDA-19 — Persistance et panne.** Secrétaire. Créer un point, vérifier la ligne dans `agenda_proposals` et l’avis du président depuis une autre session. Couper uniquement le serveur de base de recette, déclencher une lecture, rétablir PostgreSQL puis cliquer **Réessayer**. L’interface montre l’erreur et, après reprise, retrouve la même proposition en base.

## G. Résultats automatisés

| Commande ou contrôle                                                                                                                            | Résultat                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd build`                                                                                         | Réussis                                                                                                                                                                        |
| `pnpm.cmd exec tsx --test qa/auth.test.ts qa/frontend.test.ts qa/committee-api.test.ts qa/accounts-profile-api.test.ts qa/meetings-api.test.ts` | 12 réussis, 0 échoué                                                                                                                                                           |
| `pnpm.cmd exec tsx --test --test-concurrency=1 backend/tests/*.test.ts`                                                                         | 115 réussis, 0 échoué, y compris les droits par rôle, les avis personnels, le verrouillage et la concurrence                                                                   |
| `pnpm.cmd db:test`                                                                                                                              | 27 réussis, 0 échoué                                                                                                                                                           |
| `pnpm.cmd test:e2e --project=desktop --grep 'agenda :\|agenda réel' --reporter=list`                                                            | 3 réussis, 0 échoué                                                                                                                                                            |
| `pnpm.cmd test:e2e`                                                                                                                             | 69 réussis, 0 échoué en 5,9 min. 23 scénarios par format Chromium sur le build de production                                                                                   |
| Vérification Chromium complémentaire sous `node`                                                                                                | 2 parcours réussis, anglais et arabe RTL. Titre localisé, sélecteur de réunions connecté et affichage sans débordement à 390 px                                                |
| Lecture SQL dans la base de recette                                                                                                             | Motif et date de revue persistés, contenu du point rejeté édité et avis destinés au président et au secrétaire. Événements de création, rejet et édition présents dans l’audit |

Les premiers lancements simultanés ont rencontré la limite mémoire du poste. La validation backend finale exécute les mêmes fichiers en série. Sous PowerShell, la commande directe reçoit le chemin pnpm attendu par le harnais de test dans `$env:npm_execpath = Join-Path (Split-Path (Get-Command pnpm.cmd).Source) 'node_modules/pnpm/bin/pnpm.cjs'`. Les cases de la recette manuelle restent à valider séparément.

Le pilote `pg` a émis un avertissement de dépréciation déjà relevé lors de l’intégration Réunions. Les suites finales n’ont rencontré aucune erreur liée à cet avertissement. Les écritures de recette ont utilisé un PostgreSQL isolé.

## H. Limites restantes

Le dépôt, le téléchargement et la suppression autonome des pièces jointes attendent le contrat et le service de fichiers. L’édition d’un point rejeté et sa resoumission sont deux opérations distinctes. La seconde et la remise en attente par le président attendent l’arbitrage prévu dans la spécification. Les évènements restent enregistrés en PostgreSQL. La console d’audit, les notifications globales et les modules Décisions et PV demeurent dans leur périmètre actuel.
