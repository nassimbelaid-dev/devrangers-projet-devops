# Intégration frontend-backend de la gestion des comptes

## A. Analyse initiale

L’écran `/users` modifiait des comptes de simulation dans le navigateur. Il proposait une suppression, une case de statut, un rapprochement par identifiant court et des indications de permissions fictives. Ces modifications ne donnaient aucun accès réel. L’authentification et l’annuaire utilisent déjà les sessions, capacités et UUID PostgreSQL.

Le backend réserve les opérations à un administrateur actif disposant de `accounts.administer`. La création exige un mot de passe initial et donne un compte actif. Le membre réel est obligatoire pour les rôles non administrateurs et facultatif pour un administrateur. La fonction de mandat et le rôle d’accès sont indépendants. L’e-mail de connexion est distinct de l’e-mail d’annuaire. Un membre et un e-mail de connexion sont chacun uniques, comptes inactifs compris. [Livrable Comptes](../backend/ACCOUNTS_BACKEND.md) · [Authentification](Integration_Frontend_Backend_Authentification.md) · [Comité](Integration_Frontend_Backend_Committee.md) · [Règles d’intégrité](../database/REGLES_INTEGRITE.md)

| Endpoint sous `/api/v1`       | Entrée                                                       | Succès                                                                                              |
| ----------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `GET /accounts`               | `page`, `pageSize` facultatifs                               | `200` avec `{ data: AccountDto[], page: { number, size, total } }`. Tri stable et total PostgreSQL. |
| `GET /accounts/{id}`          | UUID                                                         | `200` avec le DTO de détail.                                                                        |
| `POST /accounts`              | Nom, prénom, e-mail, rôle, mot de passe initial, lien membre | `201`, DTO du compte actif.                                                                         |
| `PATCH /accounts/{id}`        | Champs administratifs modifiés                               | `200`, DTO complet actualisé. Un champ omis est conservé.                                           |
| `PATCH /accounts/{id}/status` | `{ isActive: boolean }`                                      | `200`, DTO après activation ou désactivation.                                                       |
| `GET /members`                | `q` et `page` pour le sélecteur                              | Les UUID, noms et e-mails d’annuaire alimentent les options.                                        |
| `GET /me`                     | Session existante                                            | Identité, rôle, membre et capacités à chaque revalidation.                                          |

Le DTO des comptes fournit `id`, `firstName`, `lastName`, `email`, `role`, `isActive` et `member: {id, fullName} | null`. L’enveloppe de pagination est différente de celle du comité. Le mot de passe reste limité à la requête de création. La remise du mot de passe initial à la personne reste une procédure d’équipe, hors interface. Aucune route ne permet la suppression physique, la réinitialisation ou le changement de mot de passe.

## B. Modifications

| État             | Fichiers                                                                                                 | Rôle                                                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Créés            | `src/lib/api/accounts.ts`                                                                                | Les cinq opérations Comptes et leurs types issus des DTO.                                                                                         |
| Créés            | `src/features/users/account-form.tsx` et `member-picker.tsx`                                             | Formulaire de création et d’édition, recherche et pagination de l’annuaire réel.                                                                  |
| Modifiés         | `src/features/users/users-client.tsx`                                                                    | Liste paginée, édition depuis le détail serveur, confirmation du statut, retours de mutation et demande de revalidation pour le compte connecté.  |
| Modifiés         | `src/lib/demo-account-store.ts`, `src/lib/demo-store.ts`                                                 | Retrait du CRUD navigateur et de la synchronisation fictive des sièges. Les destinataires seedés restent des fixtures pour les modules statiques. |
| Modifiés         | `src/lib/api/client.ts`, `src/lib/auth/{session,permissions}.ts` et `src/components/auth/auth-guard.tsx` | Lecture optionnelle de la pagination, rôle issu de la session, revalidation à la demande via la garde existante.                                  |
| Partagés         | `src/components/auth/api-feedback.tsx`, `src/hooks/use-api-query.ts`, `src/features/ui-text.ts`          | Erreurs et réessais, lectures annulables, traductions FR, EN et AR. Le hook du comité est déplacé et ses trois appelants sont raccordés.          |
| Supprimés        | `src/features/users/user-text.ts`                                                                        | Les traductions utiles rejoignent la localisation commune.                                                                                        |
| Créés ou adaptés | `qa/accounts-profile-api.test.ts`, `qa/e2e/accounts-profile.spec.ts`, `qa/e2e/committee.spec.ts`         | Contrats frontend, parcours navigateurs et adaptation du test de profil devenu persistant.                                                        |
| Créé             | `docs/integration/Integration_Frontend_Backend_Accounts.md`                                              | Contrats, installation et recette.                                                                                                                |

Le backend, le schéma Prisma et les migrations existants sont réutilisés tels quels. Les écritures de compte produisent l’audit PostgreSQL existant. Le journal Audit du frontend lit encore ses événements de simulation. Les mutations réelles ne créent pas de copies dans ce journal. [Livrable Profil](Integration_Frontend_Backend_Profile.md)

## C. Fonctionnement

- Ouvrir **Comptes et rôles** avec le compte administrateur. La liste affiche les rôles, statuts et liens tels que renvoyés par le serveur. L’édition charge le détail par UUID et envoie uniquement les champs modifiés. Un administrateur peut conserver, ajouter ou retirer son lien, selon le rôle résultant.
- La création transmet le mot de passe initial sans transformation. La validation de l’interface contrôle le minimum de huit caractères hors espaces périphériques et le plafond de 1 024 octets. Le champ est vidé au moment de l’envoi et absent du détail ou de l’édition. Le serveur hache le mot de passe. Aucun mot de passe, hachage ou jeton n’est placé dans le stockage JavaScript.
- Les boutons d’état demandent une confirmation. Le dernier administrateur actif est protégé côté serveur. Les modifications effectives d’e-mail, de rôle, de rattachement ou de statut révoquent les sessions de la cible. Un changement de nom seul conserve les sessions. Un compte réactivé doit se reconnecter avec ses identifiants.
- La liste se recharge après une mutation. Une modification du compte courant relance `/me` via la garde de session, ce qui actualise le nom dans la barre latérale et le menu ou redirige vers la connexion si la session est révoquée. Les autres sessions sont contrôlées à la navigation, au premier plan et lors de la vérification périodique. Le comité relit les liens par UUID.
- Les erreurs de validation `400`, de session `401`, d’autorisation ou d’origine `403`, de ressource absente `404` et de conflit `409` utilisent les messages du service. Les conflits distinguent e-mail, lien et dernier administrateur. Le retour montre la référence serveur disponible et le délai `Retry-After` pour une saturation ou une limitation. Les lectures en échec peuvent être relancées.
- Les notifications simulées restent adressées aux destinataires seedés. L’identité de connexion et les contrôles d’accès viennent du serveur. Les nouveaux comptes n’obtiennent pas automatiquement des données de simulation, et le statut d’un compte réel ne modifie pas les fixtures historiques.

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

Utiliser une base de recette isolée et une adresse de test unique. **Admin** désigne `admin@comite.test`. Le compte créé sert de cible dans un autre profil de navigateur.

- [ ] **ACC-01 · Accès et liste** — Admin. Ouvrir `/fr/users`, comparer liste, statuts, membres et total à `GET /accounts`. Avec plus de 25 comptes, naviguer aux pages suivantes. Attendu. Rôles, tri et total correspondent au serveur.
- [ ] **ACC-02 · Création et connexion** — Admin, membre sans compte. Créer un compte Membre avec son UUID, un e-mail inédit et un mot de passe de recette. Dans un autre navigateur se connecter avec cette adresse. Attendu. `201`, compte actif et authentification réussie.
- [ ] **ACC-03 · Lien facultatif** — Admin. Créer un administrateur sans membre, puis l’associer à un membre libre et retirer l’association. Attendu. Les trois états sont persistants. Les changements de lien révoquent les sessions de la cible.
- [ ] **ACC-04 · Lien obligatoire, doublons** — Admin. Tenter une création Membre sans lien, puis avec l’e-mail d’un compte existant, puis avec un membre déjà rattaché. Attendu. Validation locale pour le lien absent et `409` distinct pour chaque doublon.
- [ ] **ACC-05 · Gestion du statut** — Admin et cible connectée. Désactiver la cible après confirmation. Vérifier `/me` dans la session cible et tenter une connexion. Réactiver puis se reconnecter. Attendu. `401` tant que le compte est désactivé. L’ancien cookie reste invalide et une nouvelle connexion réussit.
- [ ] **ACC-06 · Dernier administrateur** — Un seul Admin actif. Tenter sa désactivation puis un passage au rôle Membre avec un membre réel libre. Attendu. `409 LAST_ACTIVE_ADMIN` dans les deux cas.
- [ ] **ACC-07 · Identité du compte courant** — Admin. Modifier son prénom et ouvrir le menu Profil. Modifier ensuite son e-mail de connexion. Attendu. Le menu reprend le prénom serveur sans perdre la première session. Le changement d’e-mail impose une reconnexion.
- [ ] **ACC-08 · Nouveau rôle** — Admin et cible connectée. Modifier le rôle de la cible. Reconnecter la cible et vérifier le menu et `/me`. Attendu. Session précédente révoquée et nouvelles capacités.
- [ ] **ACC-09 · Autorisations HTTP** — Membre, puis navigateur déconnecté. Ouvrir `/fr/users` et appeler `GET /api/v1/accounts`. Attendu. `403` avec la session membre, `401` sans session. Avec Admin, une écriture de recette sans origine valide reçoit `403`.
- [ ] **ACC-10 · Entrées et ressources absentes** — Admin. Soumettre un e-mail invalide, un mot de passe trop court et tester par API un UUID mal formé puis inconnu. Attendu. Validations et `400`/`404` selon le cas, sans création.
- [ ] **ACC-11 · Réessai et paginations** — Admin. Bloquer les requêtes du module, observer l’erreur, rétablir et réessayer. Rechercher plusieurs noms dans le sélecteur. Attendu. Retour à la liste réelle et résultats correspondant à la dernière recherche.
- [ ] **ACC-12 · Persistance et comité** — Admin. Recharger la liste, ouvrir le membre associé dans l’annuaire puis consulter `accounts` et `audit_events` sur la base de recette. Attendu. UUID et statut cohérents, événements d’audit sans secret.
- [ ] **ACC-13 · Responsive et simulations** — Admin puis secrétaire, en FR, EN et AR. Ouvrir Comptes sur mobile, Modifier un compte puis les notifications d’une séance de démonstration. Attendu. Formulaire lisible en RTL et parcours simulé accessible selon le rôle.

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

Le contrôle SQL direct a confirmé la création, la modification d’identité, le statut, la présence du hachage scrypt, la purge des sessions et l’audit des trois mutations. La suppression physique, la récupération de mot de passe et la consultation de l’audit PostgreSQL depuis le frontend restent hors périmètre.
