# Intégration frontend-backend du profil personnel

## A. Analyse initiale

L’identité du profil provenait déjà de `GET /api/v1/me`. Les quatre champs complémentaires, un département par défaut et la réinitialisation dépendaient encore du stockage navigateur. Les anciennes clés pouvaient conserver des données d’autres sessions sur un navigateur partagé.

Le backend expose un profil propre à l’acteur authentifié via `profile.self` pour les cinq rôles. L’unicité de `account_profiles.account_id` et l’upsert PostgreSQL garantissent une ligne par compte. Le premier GET sans ligne retourne quatre valeurs nulles et ne crée rien. Le PATCH refuse les champs d’identité, les identifiants injectés et les champs hors contrat. [Livrable Profil](../backend/PROFILE_BACKEND.md) · [Authentification](Integration_Frontend_Backend_Authentification.md) · [Intégration Comptes](Integration_Frontend_Backend_Accounts.md)

| Endpoint sous `/api/v1` | Entrée                     | Succès                                                                                    |
| ----------------------- | -------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /me`               | Cookie de session          | Identité, membre, rôle et capacités de la session.                                        |
| `GET /me/profile`       | Cookie de session          | `200`, les quatre champs privés.                                                          |
| `PATCH /me/profile`     | Au moins un champ autorisé | `200`, profil complet après l’upsert. Valeurs omises conservées, valeurs nulles effacées. |

Les limites du contrat sont 30 caractères pour `phone`, 100 pour `position`, 150 pour `department` et 500 pour `bio`. La réinitialisation envoie les quatre champs à `null`. Le rôle, l’identité de connexion, le lien membre et les permissions restent gérés par les modules Auth et Comptes. Le contrat Profil ne fournit ni profil tiers, ni avatar, ni mot de passe, ni endpoint de suppression de ligne.

## B. Modifications

| État             | Fichiers                                                                                                                              | Rôle                                                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Créé             | `src/lib/api/profile.ts`                                                                                                              | Lecture et PATCH typés sur le client de même origine.                                                                                                     |
| Modifiés         | `src/features/profile/profile-client.tsx`, `src/components/committee-ui/committee-shell.tsx`                                          | Carte d’identité de session, chargement, brouillon par compte, édition partielle, réinitialisation, retour serveur et retrait des messages de simulation. |
| Modifiés         | `src/lib/demo-account-store.ts` et `src/features/ui-text.ts`                                                                          | Retrait des anciennes clés de profil au chargement de la session et traduction des commandes.                                                             |
| Partagés         | `src/components/auth/api-feedback.tsx`, `src/hooks/use-api-query.ts`, `src/components/auth/auth-guard.tsx`, `src/lib/auth/session.ts` | Affichage et réessai des erreurs, lecture annulable, revalidation de session à la demande.                                                                |
| Créés ou adaptés | `qa/accounts-profile-api.test.ts`, `qa/e2e/accounts-profile.spec.ts` et `qa/e2e/committee.spec.ts`                                    | Contrats HTTP, tests de persistance, isolation des sessions et vérification RTL.                                                                          |
| Créé             | `docs/integration/Integration_Frontend_Backend_Profile.md`                                                                            | Documentation et scénarios de recette.                                                                                                                    |

Aucun fichier du module Profil n’a été supprimé. Les anciennes clés `devrangers:profil:v2` et `devrangers:profil:v2:<identifiant>` sont effacées du navigateur sans importer les valeurs locales dans la base. Les données déjà présentes dans PostgreSQL sont affichées. Le backend, le schéma Prisma et les migrations existants sont utilisés tels quels.

## C. Fonctionnement

- La page affiche le prénom, le nom, l’e-mail, le rôle et l’éventuel membre associé à partir de la session. Les autres composants d’identité, dont le menu utilisateur et la barre latérale, partagent la même source. Les quatre compléments apparaissent dans le profil, et le récapitulatif reflète le dernier DTO confirmé.
- Après chargement, seules les quatre informations complémentaires sont éditables. Le formulaire envoie les champs modifiés. Effacer un champ transmet `null`. Une sauvegarde réussie remplace le brouillon par le DTO serveur. La réinitialisation transmet quatre valeurs nulles et conserve le compte.
- Une lecture en échec propose un réessai. Une écriture refusée présente le message et la référence disponibles et garde la saisie. Un `401` relance la garde de session existante. Le brouillon est en mémoire et rattaché à l’identité active, avec abandon à la déconnexion ou au changement de compte.
- Les droits personnels reposent sur l’acteur authentifié du serveur. Un utilisateur ordinaire ne peut injecter ni rôle, ni identité, ni identifiant de profil tiers. Les réponses `400`, `401`, `403` et les erreurs serveur utilisent le format d’erreur commun.
- Aucun évènement d’audit ni notification n’est généré pour les champs complémentaires, conformément au contrat Profil. Les changements de nom, e-mail, rôle et membre sont administratifs et suivent la politique de session des comptes.

## D. Démarrage

Node.js 22 ou supérieur, pnpm 10, PostgreSQL 18.7 via Docker Compose. Configurer `.env` à partir de `.env.example`, avec `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`, `DATABASE_URL` et `APP_ORIGIN=http://localhost:3000`. Garder les secrets dans l’environnement local. Sous Unix, remplacer `pnpm.cmd` par `pnpm`.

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

Renseigner `SEED_DEMO_PASSWORD` et exécuter `pnpm.cmd db:seed` uniquement sur une base de démonstration à peupler. Ouvrir `http://localhost:3000/fr/sign-in`. Les comptes de recette sont `admin@comite.test`, `president@comite.test`, `secretaire@comite.test`, `archives@comite.test`, `membre@comite.test`, `yanis@comite.test` et `sara@comite.test`. Utiliser le mot de passe configuré au seed. Les migrations versionnées suffisent.

Pour les suites backend et BDD, créer une fois `comite_scientifique_test` via `docker compose exec db createdb -U comite_dev comite_scientifique_test` et renseigner `TEST_DATABASE_URL` vers cette base. Les suites créent leurs propres bases de rejeu. `TEST_DATABASE_SERVER_PORT` est facultatif et vaut `5432` pour Docker. Pour Playwright, utiliser une base navigateur distincte au nom `comite_scientifique_test_<16 caractères hexadécimaux>`, avec ses migrations et son seed.

```powershell
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd build
pnpm.cmd exec tsx --test qa/auth.test.ts qa/frontend.test.ts qa/committee-api.test.ts qa/accounts-profile-api.test.ts
pnpm.cmd test:backend
pnpm.cmd db:test
pnpm.cmd exec playwright install chromium
```

Exemple de préparation de la recette navigateur dans le terminal du serveur. Remplacer le marqueur dans l’URL par le mot de passe PostgreSQL encodé.

```powershell
docker compose exec db createdb -U comite_dev comite_scientifique_test_1213aaccff223344
$env:DATABASE_URL = 'postgresql://comite_dev:<mot-de-passe-encodé>@localhost:5433/comite_scientifique_test_1213aaccff223344'
$env:APP_ORIGIN = 'http://127.0.0.1:3100'
pnpm.cmd db:migrate:deploy
pnpm.cmd db:seed
pnpm.cmd start --hostname 127.0.0.1 --port 3100
```

Dans un second terminal où `SEED_DEMO_PASSWORD` correspond au seed de recette.

```powershell
$env:QA_URL = 'http://127.0.0.1:3100'
pnpm.cmd test:e2e
Remove-Item Env:QA_URL
```

## E. Checklist manuelle

Utiliser une base de recette isolée et ouvrir `/fr/profile` après connexion. Les cas des autres langues utilisent la même base.

- [ ] **PRO-01 · Profil vide** — Compte actif sans profil. Ouvrir la page et relever `GET /me/profile`. Attendu. Quatre champs nuls, champs vides et aucune ligne créée par la lecture.
- [ ] **PRO-02 · Identité de session** — Chacun des cinq rôles. Comparer carte, menu, barre latérale et `/me`. Attendu. Nom, prénom, e-mail et rôle cohérents. Les trois champs d’identité sont en lecture seule.
- [ ] **PRO-03 · Première sauvegarde** — Compte actif. Renseigner les quatre compléments, cliquer Enregistrer, vérifier le DTO et recharger. Attendu. Première ligne PostgreSQL et valeurs conservées.
- [ ] **PRO-04 · Mise à jour partielle** — PRO-03. Modifier uniquement le téléphone. Contrôler le JSON PATCH et ouvrir une autre session du même compte. Attendu. Seul `phone` est transmis et les autres valeurs restent disponibles.
- [ ] **PRO-05 · Effacer un champ** — PRO-03. Vider la bio et enregistrer. Attendu. `{ bio: null }`, autres valeurs conservées.
- [ ] **PRO-06 · Réinitialisation** — Profil rempli. Cliquer Réinitialiser et recharger. Attendu. Quatre valeurs nulles, identité initiale et même compte.
- [ ] **PRO-07 · Validation** — Compte actif. Tester les longueurs dans le formulaire, puis envoyer via l’API un PATCH vide, un champ trop long et un `accountId` tiers. Attendu. `400` pour chaque corps invalide, aucune modification alternative.
- [ ] **PRO-08 · Cloisonnement** — Deux comptes. Enregistrer le profil du premier, se déconnecter et se connecter avec le second dans le même navigateur, puis relire le premier dans une fenêtre privée. Attendu. Chaque compte lit ses propres valeurs.
- [ ] **PRO-09 · Session révoquée** — Compte actif et admin dans une autre session. Garder le formulaire ouvert, désactiver le compte depuis l’administration, puis tenter de sauvegarder. Attendu. `401` et reconnexion, sans persistance de la saisie.
- [ ] **PRO-10 · Échec et réessai** — Session valide. Bloquer `/me/profile` dans Réseau, recharger et rétablir l’accès. Réessayer, puis répéter pendant une sauvegarde. Attendu. Message d’erreur, saisie conservée tant que la session est valide, aucune confirmation sur échec.
- [ ] **PRO-11 · Nettoyage navigateur** — Profil navigateur contenant une ancienne clé `devrangers:profil:v2:<id>`. Ouvrir le profil et inspecter Application → Local Storage. Attendu. Clé retirée et valeurs de PostgreSQL visibles.
- [ ] **PRO-12 · Langues et mobile** — Compte actif. Ouvrir `/en/profile` et `/ar/profile` puis sauvegarder sur mobile. Attendu. Champs accessibles, libellés traduits et direction RTL en arabe.

## F. Résultats et limites

| Commande ou contrôle                                                                                                    | Résultat                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `pnpm.cmd typecheck`                                                                                                    | Réussi.                                                                                           |
| `pnpm.cmd lint` et ESLint ciblé sur les suites QA modifiées                                                             | Réussis.                                                                                          |
| `pnpm.cmd build`                                                                                                        | Réussi sur le build de production.                                                                |
| `pnpm.cmd exec tsx --test qa/auth.test.ts qa/frontend.test.ts qa/committee-api.test.ts qa/accounts-profile-api.test.ts` | 9 tests réussis.                                                                                  |
| `pnpm.cmd test:backend`                                                                                                 | 101 tests réussis sur PostgreSQL 18.7, dont 31 Comptes, 27 Profil, 31 Auth et 12 Comité.          |
| `pnpm.cmd db:test`                                                                                                      | 27 tests réussis.                                                                                 |
| `pnpm.cmd test:e2e`                                                                                                     | 63 tests réussis sur ordinateur, tablette et mobile.                                              |
| `pnpm.cmd test:e2e accounts-profile.spec.ts --reporter=list`                                                            | 9 tests réussis sur le build final, avec assertions sur les libellés anglais et arabes et le RTL. |

Les écritures des tests ont ciblé des bases isolées. Le conteneur temporaire initial est devenu indisponible au premier seed. La préparation et la recette ont abouti sur l’instance PostgreSQL 18.7 recréée. Le pilote `pg` a signalé la dépréciation des requêtes concurrentes sur une connexion transactionnelle. La suite des scénarios manuels reste à cocher.

Le contrôle SQL direct a confirmé la persistance des champs, la conservation du département après effacement du téléphone, puis la réinitialisation à quatre valeurs nulles. L’édition de l’identité, des permissions ou du mot de passe relève d’autres contrats.
