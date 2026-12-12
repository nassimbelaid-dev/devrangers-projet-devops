# Backend du profil personnel

Le module Profil du Sprint 01 permet à chaque compte actif de consulter et d’enregistrer ses informations complémentaires dans PostgreSQL. L’identité affichée dans « Mon profil » vient de `GET /api/v1/me`. Le contrat de livraison est défini dans la [fiche Profil](SPEC_BACKEND_PROFIL.md).

## Architecture

| Fichier                                         | Responsabilité                                                                                                            |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `src/app/api/v1/me/profile/route.ts`            | Expose `GET` et `PATCH` via `protectedHandler` avec la capacité `profile.self`, le runtime Node.js et `force-dynamic`.    |
| `backend/modules/profile/profile.dto.ts`        | Définit le schéma Zod strict du PATCH et les types de requête et de réponse.                                              |
| `backend/modules/profile/profile.service.ts`    | Contrôle la capacité, utilise l’identité de session, traite l’absence de ligne et orchestre la mutation transactionnelle. |
| `backend/modules/profile/profile.repository.ts` | Lit et enregistre `AccountProfile` avec Prisma et projette les quatre champs publics.                                     |
| `backend/tests/profile.test.ts`                 | Exerce les vrais Route Handlers avec Prisma et PostgreSQL sur une base isolée.                                            |

## Contrat HTTP

| Méthode | Chemin               | Entrée                                                                                                 | Succès                                                                                                            |
| ------- | -------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| GET     | `/api/v1/me/profile` | Cookie de session                                                                                      | `200`, profil complet. En l’absence de ligne, les quatre champs valent `null` et la lecture ne crée aucune ligne. |
| PATCH   | `/api/v1/me/profile` | Cookie de session, `Origin` égal à `APP_ORIGIN`, `Content-Type: application/json` et objet JSON strict | `200`, profil complet après enregistrement, y compris au premier PATCH.                                           |

| Champ        | Type             | Longueur maximale |
| ------------ | ---------------- | ----------------: |
| `phone`      | `string \| null` |                30 |
| `position`   | `string \| null` |               100 |
| `department` | `string \| null` |               150 |
| `bio`        | `string \| null` |               500 |

Le PATCH exige au moins un champ du tableau. Toute clé supplémentaire déclenche une erreur de validation. Un champ omis conserve sa valeur. Sur une première écriture, les champs omis valent `null`. Une valeur `null` efface le champ. Les chaînes vides et les espaces sont stockés tels quels. Les limites suivent la longueur JavaScript utilisée par Zod et les champs HTML, en unités UTF-16. Le caractère NUL et les paires de substitution Unicode incomplètes sont refusés afin de préserver les valeurs stockées en texte PostgreSQL.

Exemple de PATCH avec une seule propriété.

```json
{ "phone": "+213 555 00 00 00" }
```

Exemple de réponse complète à ce PATCH pour un compte sans profil préalable.

```json
{
  "data": {
    "phone": "+213 555 00 00 00",
    "position": null,
    "department": null,
    "bio": null
  }
}
```

La réinitialisation utilise le PATCH avec les quatre valeurs à `null`. Elle conserve le compte et l’identifiant de la ligne de profil. Les champs historiques `firstName`, `lastName` et `contactEmail` d’`AccountProfile` restent stockés et sont exclus du DTO.

## Accès, erreurs et confidentialité

Les rôles `ADMIN`, `PRESIDENT`, `SECRETARY`, `ARCHIVIST` et `MEMBER` possèdent `profile.self`. L’identifiant cible est celui de la session dans `actor.accountId`. L’accès d’un administrateur suit la même règle de propriété. Le handler vérifie d’abord l’origine sur les écritures, puis la session et la capacité, puis le corps. Les réponses utilisent `Cache-Control: private, no-store` et `X-Request-Id`.

| HTTP | Code                     | Cas                                                                                                   |
| ---- | ------------------------ | ----------------------------------------------------------------------------------------------------- |
| 400  | `VALIDATION_ERROR`       | Corps absent, objet vide, champ inconnu, type ou valeur invalide, maximum dépassé.                    |
| 400  | `MALFORMED_JSON`         | Flux de corps vide, JSON mal formé ou encodage UTF-8 invalide.                                        |
| 401  | `UNAUTHENTICATED`        | Session absente, invalide, expirée ou révoquée, compte inactif, ou revalidation de l’acteur en échec. |
| 403  | `ORIGIN_FORBIDDEN`       | `Origin` manquant ou différent de `APP_ORIGIN` sur PATCH.                                             |
| 403  | `FORBIDDEN`              | Capacité insuffisante selon le socle. Les cinq rôles actuels possèdent la capacité requise.           |
| 413  | `PAYLOAD_TOO_LARGE`      | Corps supérieur à 16 Kio.                                                                             |
| 415  | `UNSUPPORTED_MEDIA_TYPE` | Type de contenu absent ou différent de `application/json`.                                            |
| 500  | `INTERNAL_ERROR`         | Erreur inattendue, avec message public générique.                                                     |

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Données invalides.",
    "requestId": "b375169a-fedb-46ed-a372-313ba24e69ff"
  }
}
```

La validation Zod peut ajouter `error.details` avec les chemins et codes de validation. Le module s’appuie sur les journaux techniques du socle, qui enregistrent la référence de requête et le type ou code d’erreur sans inclure le corps ou la session.

## Persistance, concurrence et audit

Le repository lit avec `readDb`. La mutation passe par `runInCommitteeTransaction`, qui acquiert le verrou consultatif commun et réessaie les conflits transitoires reconnus. Le service appelle `revalidateActor(tx, actor)`, vérifie `profile.self` et construit les données à partir des quatre champs autorisés effectivement fournis. Le repository utilise ce même `tx` pour l’upsert sur `AccountProfile.accountId`. L’écriture et la projection scalaires répondent aux critères de l’upsert natif PostgreSQL. La clé unique garantit une ligne par compte et chaque PATCH assigne uniquement ses champs transmis. Deux premières écritures sur des champs distincts conservent ainsi les deux valeurs. [Critères d’upsert Prisma](https://www.prisma.io/docs/orm/v7/reference/prisma-client-reference#database-upsert-query-criteria)

MET-30 impose la traçabilité des opérations sensibles. La fiche Profil et la liste des mutations à contrôler au Sprint 03 ne désignent aucun événement pour l’édition de ces quatre champs personnels. Cette livraison émet donc zéro événement d’audit et zéro notification pour le profil. L’équipe peut confirmer le classement de cette opération lors de l’harmonisation du catalogue Sprint 03. [Fiche Audit](sprint03/SPEC_BACKEND_AUDIT.md) · [Règles d’intégrité](../database/REGLES_INTEGRITE.md)

Le contrat du sprint retient un module `profile` autonome, quatre champs complémentaires et une réinitialisation par PATCH. L’architecture générale associe le profil au module Comptes et présente une réinitialisation par DELETE. Le guide BDD montre une suppression de ligne, tandis que la matrice des rôles décrit aussi des champs d’identité modifiables dans l’ancien prototype. Le fichier référencé `Demande_API_Profil_et_Comptes.md` est absent de l’arbre de la branche. [Architecture backend](../ARCHITECTURE_BACKEND.md) · [Guide BDD](../database/GUIDE_INTEGRATION_BACKEND.md) · [Matrice des rôles](../ROLES_ET_PERMISSIONS.md)

## Vérifications automatisées

Préparer la base de contrôle dédiée via [Tests automatisés PostgreSQL](../database/TESTS_BDD.md), installer les dépendances avec le lockfile et générer Prisma Client. `TEST_DATABASE_URL` est obligatoire. L’infrastructure vérifie le rôle et la base, crée une base vierge par suite, puis rejoue les migrations et le seed avant les appels HTTP. Une instance hors Compose sur le port local 5433 utilise aussi `TEST_DATABASE_SERVER_PORT=5433` pour vérifier le port réel côté PostgreSQL.

```bash
pnpm db:validate
pnpm db:generate
pnpm typecheck
pnpm lint
pnpm test:backend
pnpm db:test
pnpm build
```

`profile.test.ts` couvre le cycle de vie du profil, les valeurs conservées et effacées, la préservation du compte et de `GET /me`, la validation HTTP et Zod, les cinq rôles, les sessions refusées, l’isolation, la revalidation avant l’upsert et les premières écritures concurrentes. `test:backend` exécute aussi les scénarios Auth et Comité.

| Suite exécutée sur PostgreSQL 18 isolé                           | Réussis | Échecs | Ignorés |
| ---------------------------------------------------------------- | ------: | -----: | ------: |
| `pnpm test:backend` — Profil                                     |      27 |      0 |       0 |
| `pnpm test:backend` — Authentification et permissions            |      31 |      0 |       0 |
| `pnpm test:backend` — Comité, membres, mandats et sièges         |      12 |      0 |       0 |
| `pnpm db:test` — migrations, seed, contraintes et historique SQL |      27 |      0 |       0 |

## Recette Postman

Les statuts ci-dessous sont les résultats attendus du parcours manuel. Les tests automatisés ont exécuté les vrais handlers avec des objets `Request`.

Pour la recette manuelle, configurer un environnement local de démonstration avec PostgreSQL, `DATABASE_URL`, `APP_ORIGIN` et le seed. Appliquer les migrations avec `pnpm db:migrate:deploy`, charger les comptes de démonstration avec `pnpm db:seed` et démarrer `pnpm dev`. Utiliser un compte de démonstration sans profil pour observer la première création.

1. Créer la variable Postman `baseUrl` avec l’origine exacte, par exemple `http://localhost:3000`. Utiliser le même hôte pour toutes les requêtes. Renseigner une variable privée `demoPassword` avec la valeur locale utilisée lors du seed.
2. Envoyer `POST {{baseUrl}}/api/v1/auth/sign-in` avec `Origin: {{baseUrl}}`, `Content-Type: application/json` et le corps suivant. Attendre `200` et laisser le gestionnaire de cookies Postman enregistrer le cookie HttpOnly `comite_session` en HTTP, ou `__Host-comite_session` en HTTPS.
3. Appeler `GET {{baseUrl}}/api/v1/me` puis `GET {{baseUrl}}/api/v1/me/profile` avec ce cookie, sans corps. Attendre respectivement l’identité et une réponse avec les quatre valeurs à `null` pour un compte sans profil.
4. Envoyer `PATCH {{baseUrl}}/api/v1/me/profile` avec le cookie et les mêmes en-têtes d’origine et de contenu que la connexion. Envoyer le corps partiel ci-dessous. Attendre `200` et le profil complet. Confirmer les valeurs avec un nouveau GET.
5. Envoyer le corps de réinitialisation ci-dessous avec les mêmes en-têtes. Attendre `200` et quatre valeurs à `null`. Confirmer avec un GET.
6. Rejouer un PATCH avec `{}` pour obtenir `400 VALIDATION_ERROR`, puis sans `Origin` pour obtenir `403 ORIGIN_FORBIDDEN`. Désactiver le gestionnaire de cookies ou retirer le cookie et rejouer le GET pour obtenir `401 UNAUTHENTICATED`.

Connexion.

```json
{ "email": "admin@comite.test", "password": "{{demoPassword}}" }
```

Mise à jour partielle.

```json
{ "position": "Enseignant", "department": "Informatique" }
```

Réinitialisation.

```json
{ "phone": null, "position": null, "department": null, "bio": null }
```

## Raccordement frontend

- Lire l’identité via le service d’authentification existant et les quatre champs via `apiRequest<ProfileDto>("/me/profile")`. Le client applique le préfixe `/api/v1`, transmet les cookies de même origine et retourne déjà `body.data`.
- Raccorder la sauvegarde à `PATCH /me/profile` avec les champs modifiés. Afficher `null` comme une chaîne vide dans le formulaire et envoyer explicitement `null` pour effacer une valeur. Resynchroniser le formulaire avec le DTO reçu après succès.
- Raccorder la réinitialisation au PATCH à quatre valeurs `null`. Maintenir les états de chargement, sauvegarde et erreur, et utiliser le parcours de reconnexion du client sur `401`.
- L’écran actuel utilise `localStorage`, avec un département initial de démonstration. La future intégration doit prendre PostgreSQL comme source de vérité et décider explicitement du sort des anciennes valeurs locales. [Intégration de l’authentification](../integration/Integration_Frontend_Backend_Authentification.md)
