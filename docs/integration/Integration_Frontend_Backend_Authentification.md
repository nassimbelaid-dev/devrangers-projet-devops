# Intégration frontend-backend de l’authentification

## A. Analyse initiale

L’application sert les pages Next.js et les routes API Node.js depuis la même origine. Le frontend vérifiait des identifiants intégrés au bundle, stockait un compte courant dans `localStorage` et utilisait le cookie `demo-auth`. Il possédait sa propre matrice de permissions. Le formulaire affichait les comptes et un mot de passe de démonstration.

Le backend vérifie le mot de passe scrypt du compte PostgreSQL avec Prisma. La migration `20261127120000_account_sessions` crée les sessions avec référence au compte, expiration et empreinte unique du jeton. Le jeton opaque reste dans le cookie HttpOnly. Le service relit la session, le compte actif, le rôle et le membre à chaque requête protégée. Les cinq rôles définis dans Prisma sont transportés en majuscules. Le suppléant porte le rôle `MEMBER` et le module de scrutin vérifie sa représentation dans la simulation locale.

Les UUID PostgreSQL diffèrent des identifiants courts des fixtures de réunion, de membre et de notification. Les données d’identité du profil local pouvaient aussi masquer les valeurs du compte connecté. La liste locale des comptes combinait les destinataires fictifs et les identifiants de connexion. L’API fournit trois opérations sans CRUD des comptes ou du profil.

| Méthode et route             | Entrée                                                                             | Succès                                                                               | Erreurs pertinentes                                                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/auth/sign-in`  | JSON strict `email`, `password`. E-mail normalisé, mot de passe transmis tel quel. | `200` et `{ data: { user, expiresAt } }`, cookie de session.                         | `400` validation, `401` pour mot de passe erroné, compte inconnu ou désactivé, `403` origine, `413` taille, `415` type de contenu, `429` limite, `500/503` indisponibilité. |
| `GET /api/v1/me`             | Cookie transmis par le navigateur.                                                 | `200` et `{ data: { id, email, firstName, lastName, role, member, capabilities } }`. | `401` session absente, invalide, expirée ou compte désactivé, `500` erreur serveur.                                                                                         |
| `POST /api/v1/auth/sign-out` | Aucun corps. Cookie transmis s’il est présent.                                     | `204`, révocation et effacement du cookie. Appel idempotent.                         | `403` origine, `500` erreur serveur.                                                                                                                                        |

Les erreurs JSON ont une enveloppe `error` avec `code`, `message`, `requestId` et des détails de validation selon le cas. Les réponses d’authentification sont privées et portent `no-store`.

Références du dépôt. [Livrable backend](../backend/Livrable_Backend_Authentification.md) · [Contrat HTTP](../AUTH_BACKEND.md) · [Rôles et permissions](../ROLES_ET_PERMISSIONS.md) · [Architecture backend](../ARCHITECTURE_BACKEND.md) · [Intégrité des données](../database/REGLES_INTEGRITE.md)

## B. Modifications

### Fichiers créés

| Fichier                                                             | Responsabilité                                                                                                                                  |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/api/client.ts`                                             | Préfixe relatif `/api/v1`, JSON, cookies de même origine, délai d’attente et erreurs typées.                                                    |
| `src/lib/api/auth.ts`                                               | Service des trois opérations et partage des types DTO à la compilation. Ajouter les futurs services métier à côté.                              |
| `src/lib/auth/server.ts`                                            | Vérification de la session depuis les en-têtes Next.js avec le service backend et mise en commun du résultat à l’échelle du rendu.              |
| `src/lib/auth/session.ts`                                           | Identité en mémoire, adaptation du rôle et lien facultatif vers le membre fictif.                                                               |
| `src/lib/auth/permissions.ts`                                       | Correspondance entre commandes de l’interface et capacités du serveur.                                                                          |
| `src/lib/auth/redirect.ts`                                          | Construction de la reprise et validation des redirections vers la langue courante.                                                              |
| `src/components/auth/auth-guard.tsx`                                | État de session, revalidation, refus de page et redirection.                                                                                    |
| `src/components/auth/session-feedback.tsx`                          | Écran d’erreur de session et réessai.                                                                                                           |
| `src/components/auth/sign-in-form.tsx`                              | Formulaire réel, états d’envoi et messages localisés.                                                                                           |
| `src/lib/demo-accounts.ts`, `src/lib/demo-account-store.ts`         | Fixtures et administration de la simulation sans champ mot de passe. Rapprochement des UUID de seed et migration des anciennes données locales. |
| `qa/auth.test.ts`, `qa/e2e/auth.spec.ts`                            | Contrats du client, redirections, capacités et parcours avec PostgreSQL et Chromium.                                                            |
| `docs/integration/Integration_Frontend_Backend_Authentification.md` | Documentation et procédure de recette.                                                                                                          |

### Fichiers modifiés

| Fichiers                                                                                                                                                                                                                                                                     | Modification                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/[lang]/sign-in/page.tsx`, `src/app/[lang]/(dashboard-layout)/layout.tsx`, `src/app/[lang]/(dashboard-layout)/{audit,users}/page.tsx`, `src/middleware.ts`                                                                                                           | Formulaire réel, protection des pages et des deux routes d’administration, conservation de l’URL de reprise, routage localisé.                                          |
| `src/components/layout/{command-menu,notification-dropdown,sidebar,user-dropdown}.tsx`, `src/components/layout/horizontal-layout/top-bar-header-menubar.tsx`                                                                                                                 | Menus filtrés, identité réelle et déconnexion.                                                                                                                          |
| `src/features/profile/profile-client.tsx`, `src/features/users/{users-client.tsx,user-text.ts}`                                                                                                                                                                              | Identité PostgreSQL en lecture seule, préférences complémentaires locales et écran de comptes simulés sans mot de passe.                                                |
| `src/features/{agenda/agenda-client,audit/audit-client,decisions/decisions-actions-client,meetings/meeting-details,meetings/meetings-client,members/members-client,notifications/notification-reminder-scheduler,notifications/notifications-client,votes/votes-client}.tsx` | Remplacement des accès à la session fictive par l’identité réelle et adaptation des actions liées à l’authentification.                                                 |
| `src/features/documents/{document-details,document-form,documents-client,minutes-editor}.tsx`, `src/features/documents/access.ts`, `src/features/dashboard/dashboard-data.ts`, `src/features/notifications/utils.ts`                                                         | Lecture de l’identité réelle et maintien des règles de visibilité des données simulées.                                                                                 |
| `src/lib/{demo-audit,demo-business,demo-store,demo-visibility}.ts`                                                                                                                                                                                                           | Adaptation des types et des destinataires, migration des anciens identifiants de notification et garde des opérations locales.                                          |
| `src/features/ui-text.ts`, `src/data/dictionaries/{fr,en,ar}.json`                                                                                                                                                                                                           | Messages de connexion et de session, retrait des identifiants affichés.                                                                                                 |
| `prisma/seed/data.ts`                                                                                                                                                                                                                                                        | Import des fixtures sans mot de passe. Identifiants et données semés conservés.                                                                                         |
| `qa/frontend.test.ts`, `qa/e2e/committee.spec.ts`, `qa/playwright.config.ts`                                                                                                                                                                                                 | Tests métier conservés, formulaires et profil adaptés, configuration d’origine et de mot de passe de recette.                                                           |
| `src/app/api/v1/auth/{sign-in,sign-out}/route.ts`, `src/app/api/v1/me/route.ts`, `src/lib/prisma.ts`                                                                                                                                                                         | Export des trois handlers avec une signature publique Next.js à un seul argument. Connexions Prisma en UTC pour aligner l’expiration persistée sur le DTO et le cookie. |
| `.env.example`, `tests/database/environment.ts`                                                                                                                                                                                                                              | Port interne PostgreSQL configurable pour les suites en environnement local isolé. La configuration Docker reste la valeur par défaut.                                  |

Fichiers supprimés. `src/lib/static-auth.ts`, `src/components/auth/static-auth-guard.tsx`, `src/components/auth/static-sign-in.tsx`.

Les services, contrôles d’autorisation, schéma Prisma et migrations existants sont utilisés directement. Les signatures exportées des routes sont adaptées au contrôle de types Next.js. Le fuseau UTC sur la connexion Prisma corrige le décalage constaté entre le cookie et l’expiration stockée lorsque la session PostgreSQL utilise un fuseau local. La compatibilité des UUID est contrôlée par un test qui les compare au seed. Les anciennes clés de session sont supprimées et les anciennes fiches de comptes simulés sont réécrites sans leur champ mot de passe. Le mot de passe réel est utilisé uniquement pour l’envoi du formulaire.

## C. Fonctionnement

1. **Connexion.** Le formulaire envoie les identifiants à la route du même hôte. Le navigateur applique le cookie renvoyé par le serveur. La page ouvre la destination interne de la langue courante ou le tableau de bord. Une réponse négative reste sur la page et affiche un message localisé.
2. **Accès privé et récupération.** Le layout serveur utilise le service de session partagé par `/me`. À défaut de session valide, il redirige en conservant le chemin et la requête. Les pages Comptes et Audit exigent aussi leur capacité côté serveur. Le client obtient les informations actualisées par `/me` et conserve l’identité en mémoire.
3. **Rôles et permissions.** Les capacités reçues alimentent la barre latérale, le menu horizontal, la recherche et les actions. Les données fictives gardent leurs contrôles contextuels de propriétaire, invitation et mandat. Les actions en PostgreSQL restent soumises aux contrôles des futurs handlers métier. Le profil affiche nom, prénom, e-mail, rôle et membre associé de la base. Téléphone, fonction, département et présentation restent des préférences locales.
4. **Vérification et expiration.** Le serveur vérifie les accès entrants. Pendant l’utilisation, le client vérifie également au changement de page, au retour au premier plan et toutes les 30 secondes dans un onglet visible. Un `401` masque l’espace privé et redirige vers la connexion. Une erreur réseau ou serveur affiche un réessai. La durée absolue est de 12 heures par défaut et le cookie persistant peut survivre à la fermeture du navigateur selon ses réglages.
5. **Déconnexion.** Le menu lance le POST. Sur `204`, le client abandonne l’identité et revient à la connexion. En cas d’échec, il affiche un message et permet de réessayer. Les autres onglets constatent la révocation à la prochaine vérification. Les sessions créées dans des navigateurs distincts sont indépendantes.

## D. Démarrage et tests

Prérequis. Node.js 22 ou ultérieur, pnpm 10 ou ultérieur, Docker Compose avec le moteur démarré et Chromium Playwright pour les tests navigateur. À la racine, créer `.env` depuis `.env.example` si nécessaire, puis renseigner les valeurs locales suivantes.

| Variable                                        | Valeur ou règle                                                                                                                                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `APP_ORIGIN`, `BASE_URL`                        | `http://localhost:3000`. Utiliser cette adresse dans le navigateur, y compris l’hôte et le port exacts.                                                                                                      |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PORT` | `comite_scientifique`, `comite_dev`, `5433` pour le Compose et le seed du dépôt.                                                                                                                             |
| `POSTGRES_PASSWORD`, `DATABASE_URL`             | Choisir un mot de passe local et composer `postgresql://comite_dev:<mot-de-passe-encodé>@localhost:5433/comite_scientifique`.                                                                                |
| `SEED_DEMO_PASSWORD`                            | Choisir une valeur privée de test de 8 caractères au minimum et 1 024 octets au maximum. Le seed crée les comptes sur une base vierge. Changer cette valeur ultérieurement conserve les hachages déjà créés. |
| `TEST_DATABASE_URL`                             | Pour les suites PostgreSQL, connexion dédiée à `comite_scientifique_test` via l’utilisateur et le port du Compose.                                                                                           |
| `TEST_DATABASE_SERVER_PORT`                     | Facultatif. Port d’écoute effectif de PostgreSQL pour les tests, `5432` dans le conteneur Compose. La connexion via `TEST_DATABASE_URL` passe toujours par le port local `5433`.                             |
| `SESSION_TTL_SECONDS`                           | Facultatif, `43200` par défaut et `300` au minimum. Un changement exige un redémarrage et une nouvelle connexion.                                                                                            |

```powershell
pnpm install --frozen-lockfile
docker compose up -d --wait db
pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed
pnpm dev
```

Ouvrir `http://localhost:3000/fr/sign-in`. Le même processus Next.js sert le frontend et le backend. Le seed crée `admin@comite.test`, `president@comite.test`, `secretaire@comite.test`, `archives@comite.test`, `membre@comite.test`, `yanis@comite.test` et `sara@comite.test`. Utiliser la valeur privée choisie au moment du seed. Nadia est titulaire du siège 03 et Sara est sa suppléante.

```powershell
pnpm typecheck
pnpm lint
pnpm build
pnpm exec tsx --test qa/auth.test.ts qa/frontend.test.ts
docker compose exec db createdb -U comite_dev comite_scientifique_test
pnpm test:backend
pnpm db:test
pnpm exec playwright install chromium
$env:QA_URL = 'http://localhost:3000'
pnpm test:e2e
Remove-Item Env:QA_URL
```

Créer la base de contrôle une seule fois et renseigner `TEST_DATABASE_URL` avant les deux suites PostgreSQL. Pour cibler l’application déjà démarrée, exécuter Playwright dans un second terminal et fournir le mot de passe du seed via `.env` ou l’environnement. Sans `QA_URL`, Playwright démarre Next.js au port 3100 avec l’origine de recette correspondante. Pour une validation de production, lancer `pnpm build`, puis `pnpm start` avec la même configuration d’origine.

## E. Checklist manuelle

Préparer une base de recette jetable pour les cas impliquant une modification SQL. Conserver une fenêtre privée déconnectée et plusieurs profils de test. Lancer les cas d’erreurs de connexion sur des comptes distincts si le rate limit est déjà actif.

- [ ] AUTH-01 · **Connexion et reprise**

  - Préconditions. Session absente, compte actif.
  - Étapes. Ouvrir `/fr/meetings?meeting=r2`, saisir les identifiants, soumettre.
  - Résultat attendu. Connexion, retour à la réunion demandée et envoi d’un cookie HttpOnly.

- [ ] AUTH-02 · **Mot de passe incorrect**

  - Préconditions. Compte actif.
  - Étapes. Saisir un mauvais mot de passe.
  - Résultat attendu. `401`, erreur générique, formulaire encore utilisable.

- [ ] AUTH-03 · **Compte inconnu**

  - Préconditions. Fenêtre déconnectée.
  - Étapes. Saisir un e-mail inconnu valide.
  - Résultat attendu. Même message et statut qu’AUTH-02.

- [ ] AUTH-04 · **Validation**

  - Préconditions. Formulaire ouvert.
  - Étapes. Soumettre vide, puis saisir un e-mail incorrect et soumettre.
  - Résultat attendu. Le navigateur bloque les champs requis et l’e-mail mal formé. Un corps hors contraintes est rejeté par l’API.

- [ ] AUTH-05 · **Compte désactivé**

  - Préconditions. Base de recette, compte actif connu.
  - Étapes. Désactiver le compte via Prisma Studio. Tenter la connexion avec le bon mot de passe, puis réactiver le compte.
  - Résultat attendu. Même erreur qu’AUTH-02.

- [ ] AUTH-06 · **Droits administrateur**

  - Préconditions. Compte administrateur.
  - Étapes. Ouvrir Comptes, Audit, Membres, Réunions et Votes.
  - Résultat attendu. Comptes, Audit et gestion des membres disponibles. Pas de commandes de conduite de séance ou de vote.

- [ ] AUTH-07 · **Droits président**

  - Préconditions. Compte président.
  - Étapes. Ouvrir une réunion planifiée ou en cours, l’agenda et les scrutins.
  - Résultat attendu. Conduite de séance, revue d’agenda, décisions et scrutin selon l’état de la réunion. Comptes et Audit absents.

- [ ] AUTH-08 · **Droits secrétaire**

  - Préconditions. Compte secrétaire.
  - Étapes. Ouvrir Réunions, Documents et PV.
  - Résultat attendu. Planification, convocations, dépôt et rédaction disponibles selon l’état. Aucune commande de signature ou création de décision.

- [ ] AUTH-09 · **Droits archiviste**

  - Préconditions. Compte archiviste.
  - Étapes. Ouvrir les documents et un PV signé, puis les scrutins.
  - Résultat attendu. Archivage des éléments éligibles. Aucun vote.

- [ ] AUTH-10 · **Titulaires et suppléante**

  - Préconditions. Comptes Nadia, Yanis et Sara, réunions et scrutins compatibles.
  - Étapes. Se connecter avec chacun, ouvrir les réunions, l’agenda et les votes.
  - Résultat attendu. Accès selon les invitations. Une seule voix par siège, avec priorité au titulaire présent et suppléance selon les règles locales.

- [ ] AUTH-11 · **Profil et barre latérale**

  - Préconditions. Compte connecté avec membre associé.
  - Étapes. Comparer profil, menu utilisateur, barre latérale et réponse `/me`. Modifier le téléphone et recharger.
  - Résultat attendu. Identité et rôle concordants, identité en lecture seule, téléphone local restauré.

- [ ] AUTH-12 · **Menus et recherche**

  - Préconditions. Chaque rôle disponible.
  - Étapes. Comparer les menus latéral et horizontal et chercher Comptes/Audit.
  - Résultat attendu. Seul l’administrateur dispose des entrées d’administration. Les actions suivent les capacités et le contexte.

- [ ] AUTH-13 · **URL interdite**

  - Préconditions. Compte autre qu’administrateur.
  - Étapes. Ouvrir directement `/fr/users` et `/fr/audit`.
  - Résultat attendu. Écran de refus, aucune vue d’administration.

- [ ] AUTH-14 · **Visiteur anonyme**

  - Préconditions. Fenêtre privée sans cookie.
  - Étapes. Ouvrir `/ar/audit` ou une autre page privée.
  - Résultat attendu. Redirection vers la connexion de la même langue, avec reprise locale.

- [ ] AUTH-15 · **Rechargement et nouvel onglet**

  - Préconditions. Session valide.
  - Étapes. Recharger le profil puis l’ouvrir dans un second onglet.
  - Résultat attendu. Identité retrouvée dans les deux cas.

- [ ] AUTH-16 · **Fermeture du navigateur**

  - Préconditions. Session valide, conservation des cookies activée.
  - Étapes. Fermer le navigateur puis rouvrir le profil avant l’échéance.
  - Résultat attendu. Session retrouvée si le navigateur a conservé le cookie.

- [ ] AUTH-17 · **Déconnexion et révocation**

  - Préconditions. Deux onglets connectés.
  - Étapes. Se déconnecter via le menu, ouvrir l’autre onglet, revisiter le profil.
  - Résultat attendu. Retour à la connexion, cookie effacé, `/me` renvoie `401`, accès privé refusé.

- [ ] AUTH-18 · **Expiration**

  - Préconditions. Base de recette et TTL de 300 s.
  - Étapes. Redémarrer avec le TTL, se connecter, attendre cinq minutes et faire une navigation privée.
  - Résultat attendu. `401` ou redirection serveur, nouvelle connexion requise. Restaurer le TTL.

- [ ] AUTH-19 · **Révocation et compte désactivé en cours de session**

  - Préconditions. Base de recette et onglet connecté.
  - Étapes. Supprimer la session de ce compte via Prisma Studio, revenir à l’onglet. Refaire avec une désactivation du compte, puis restaurer l’état.
  - Résultat attendu. Les deux essais rendent la session invalide et ramènent à la connexion.

- [ ] AUTH-20 · **Limite anti-abus**

  - Préconditions. Compte de recette et fenêtre vierge côté serveur.
  - Étapes. Enchaîner les échecs jusqu’à dépasser la limite configurée.
  - Résultat attendu. `429` et message d’attente. L’en-tête `Retry-After` est présent.

- [ ] AUTH-21 · **API indisponible**

  - Préconditions. Page déjà chargée et outils réseau du navigateur.
  - Étapes. Bloquer `/api/v1/auth/sign-in` puis soumettre. Connecté, bloquer `/api/v1/me` et provoquer une vérification. Rétablir le réseau.
  - Résultat attendu. Message d’indisponibilité, espace privé masqué en cas d’échec de vérification et réessai possible.

- [ ] AUTH-22 · **PostgreSQL indisponible**

  - Préconditions. Compose de recette et session ouverte.
  - Étapes. Exécuter `docker compose stop db`, vérifier connexion et `/me`, puis relancer la base et cliquer sur Réessayer.
  - Résultat attendu. Erreur de service sans identité de secours. Une session encore valide récupère après restauration.

- [ ] AUTH-23 · **Chargement**

  - Préconditions. Outils réseau avec limitation de débit.
  - Étapes. Soumettre, observer le bouton, puis déconnecter.
  - Résultat attendu. Envoi indiqué, bouton désactivé durant la requête et retour explicite après succès ou erreur.

- [ ] AUTH-24 · **Stockage et redirections**

  - Préconditions. Outils Réseau et Application.
  - Étapes. Contrôler les cookies et le stockage après connexion. Tester `next=//example.org` à la connexion.
  - Résultat attendu. Cookie HttpOnly et SameSite Lax, absence de secret dans les réponses et le stockage JS, reprise vers le tableau de bord pour l’URL externe.

- [ ] AUTH-25 · **Non-régression métier**
  - Préconditions. Comptes président, secrétaire, archiviste, administrateur et membres du seed.
  - Étapes. Vérifier réunions, agenda, membres/sièges, décisions, actions, vote, PV, notifications ciblées et audit. Refaire un accès en anglais et en arabe, y compris sur mobile.
  - Résultat attendu. Données et transitions locales disponibles selon l’acteur, notifications ciblées, rendu RTL et navigation cohérents.

## F. Résultats automatisés

| Vérification                                                               | Résultat                                                                                                                                                                                            |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm db:generate`                                                         | Client Prisma 7.10.1 généré.                                                                                                                                                                        |
| Sept migrations puis `pnpm db:seed` sur une base de recette isolée         | Les migrations SQL ont été appliquées par `psql`. Le seed a inséré 84 lignes, dont sept comptes. Les tests dédiés ont aussi exécuté `db:migrate:deploy` avec Prisma.                                |
| `pnpm typecheck`, `pnpm lint`, ESLint sur les fichiers TypeScript modifiés | Réussis.                                                                                                                                                                                            |
| `pnpm build`                                                               | Réussi après correction du type d’export des trois routes.                                                                                                                                          |
| `pnpm exec tsx --test qa/auth.test.ts qa/frontend.test.ts`                 | 5/5, dont les règles de non-régression des workflows simulés et la correspondance des UUID du seed.                                                                                                 |
| `pnpm test:backend`                                                        | 31/31 après correction de l’écart d’une heure observé avec le fuseau local de PostgreSQL. La suite confirme notamment le refus d’un compte désactivé, l’expiration, le rate limit et la révocation. |
| `pnpm db:test`                                                             | 25/27 sur PostgreSQL 17.8 natif. La suite attend `btree_gist` 1.8 et le code `23001` pour une suppression de compte protégée par FK. L’environnement a renvoyé `btree_gist` 1.7 et `23503`.         |
| Vérification HTTP et SQL sur le build démarré                              | Authentification `200`, identité `200`, déconnexion `204`, réutilisation de l’ancien cookie refusée avec `401`. Le nombre de sessions du compte a diminué en PostgreSQL.                            |

| `pnpm test:e2e --reporter=line --workers=3` sur le dernier build | 51/51 sur Chromium ordinateur, tablette et mobile. Le premier passage avait échoué sur un sélecteur qui incluait l’annonceur de route Next.js. La reprise ciblée puis la suite complète ont réussi après correction. |

Docker Desktop ne répondait pas. Les vérifications PostgreSQL ont utilisé une instance native isolée avec `TEST_DATABASE_SERVER_PORT` renseigné pour les suites dédiées. Les deux assertions propres à l’environnement de la suite d’intégrité restent à confirmer sur PostgreSQL 18.7 sous Compose.

`node qa/audit-statique.cjs` a terminé avec zéro erreur et un avertissement historique. Son détecteur de template signale le dossier `src/app/api`, qui héberge les routes d’authentification actives.

## G. Anomalies et points restants

- La gestion réelle des comptes et des profils, le changement de mot de passe et sa réinitialisation dépendent d’API futures. L’écran Comptes administre la simulation. Une modification locale de rôle ou de statut ne change pas les droits PostgreSQL.
- Pour un membre PostgreSQL hors seed, l’identité et les droits généraux fonctionnent. Les actions locales qui exigent une relation à un membre des fixtures restent indisponibles.
- La création de décisions reste réservée au président, selon la matrice de capacités livrée. La divergence signalée dans le livrable sur les droits du secrétaire reste à arbitrer.
- Le rate limit du backend est en mémoire et par instance. La session a une échéance absolue sans renouvellement glissant. Une reconnexion remplace le cookie du navigateur. Les sessions précédentes prennent fin à leur révocation ou à leur échéance.

Les documents d’architecture de la maquette retracent l’ancienne authentification statique. Ce document décrit l’état intégré.
