# Backend de l’administration des comptes

Ce module expose les opérations PostgreSQL de l’écran **Utilisateurs**. Toute route requiert une session valide d’un compte `ADMIN` actif et la capacité `accounts.administer`. Les écritures passent par le contrôle d’origine `APP_ORIGIN` et le parseur JSON de `protectedHandler`. Le contrat de livraison est défini dans la [fiche Comptes](SPEC_BACKEND_COMPTES.md).

## Architecture

| Fichier                                               | Responsabilité                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/app/api/v1/accounts/route.ts`                    | Liste paginée et création.                                                                                                     |
| `src/app/api/v1/accounts/[id]/route.ts`               | Consultation et modification de l’identité administrative.                                                                     |
| `src/app/api/v1/accounts/[id]/status/route.ts`        | Activation et désactivation.                                                                                                   |
| `backend/modules/accounts/accounts.dto.ts`            | Validation Zod stricte, normalisation et DTO public.                                                                           |
| `backend/modules/accounts/accounts.service.ts`        | Autorisations, intégrité, révocations, audit et transactions.                                                                  |
| `backend/modules/accounts/accounts.repository.ts`     | Accès à PostgreSQL via Prisma, projections explicites et tri.                                                                  |
| `backend/modules/audit/audit.service.ts`              | Primitive transactionnelle `record(tx, event)`.                                                                                |
| `backend/http/handler.ts`, `backend/http/response.ts` | Ajout optionnel des métadonnées `page` au succès JSON. Les autres succès conservent leur enveloppe actuelle.                   |
| `backend/modules/auth/auth.service.ts`                | Relecture de l’adresse de connexion sous le verrou avant émission d’une session, y compris après une modification concurrente. |
| `backend/tests/accounts.test.ts`                      | Recette par les vrais Route Handlers, Prisma et une base PostgreSQL dédiée.                                                    |

## Contrat HTTP

| Méthode et route                     | Entrée                                                                           | Succès                                                                       |
| ------------------------------------ | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `GET /api/v1/accounts`               | `page` et `pageSize` facultatifs                                                 | `200` avec `{ data: AccountDto[], page: { number, size, total } }`.          |
| `GET /api/v1/accounts/{id}`          | UUID du compte                                                                   | `200` avec `{ data: AccountDto }`.                                           |
| `POST /api/v1/accounts`              | `firstName`, `lastName`, `email`, `role`, `password` et `memberId` selon le rôle | `201` avec `{ data: AccountDto }`. Le compte est actif et l’UUID est généré. |
| `PATCH /api/v1/accounts/{id}`        | Au moins un champ parmi `firstName`, `lastName`, `email`, `role`, `memberId`     | `200` avec `{ data: AccountDto }`.                                           |
| `PATCH /api/v1/accounts/{id}/status` | Exactement `{ "isActive": false }` ou `{ "isActive": true }`                     | `200` avec `{ data: AccountDto }`.                                           |

La liste contient les comptes actifs et inactifs, triés par `lastName`, `firstName` puis `id`. `page` est un entier décimal positif représentable exactement en JavaScript, par défaut 1. `pageSize` accepte de 1 à 100, avec 25 par défaut. Les paramètres inconnus et répétés sont rejetés. Une page hors résultat contient `data: []` avec le total global. Le total et les lignes proviennent du même instantané PostgreSQL.

Exemple de réponse de détail ou de mutation.

```json
{
  "data": {
    "id": "e6aa666f-a49f-4543-84ae-433fe3dc8fd0",
    "firstName": "Jeanne",
    "lastName": "Martin",
    "email": "jeanne.martin@example.test",
    "role": "MEMBER",
    "isActive": true,
    "member": {
      "id": "ea0fac73-42c0-4520-b8e6-385f5d62b153",
      "fullName": "Jeanne Martin"
    }
  }
}
```

`member` vaut `null` en l’absence de rattachement. Les rôles Prisma transportés sont `ADMIN`, `PRESIDENT`, `SECRETARY`, `ARCHIVIST` et `MEMBER`. Les projections publiques excluent le profil privé, le mot de passe, son empreinte, les sessions et les jetons. Toutes les réponses utilisent `Cache-Control: private, no-store` et `X-Request-Id`.

## Validation et règles métier

- Le prénom et le nom sont des chaînes non vides après retrait des espaces périphériques. L’e-mail est normalisé par trim et conversion en minuscules, puis validé comme pour la connexion avec une limite de 254 caractères.
- Le mot de passe initial suit la politique du seed avec au moins huit caractères après trim et au plus 1 024 octets UTF-8. Le hachage scrypt reçoit la valeur originale avant l’ouverture de la transaction. La procédure de remise à l’utilisateur reste à confirmer avant intégration. [Politique du seed](../database/SEED.md)
- Le rôle de connexion est indépendant de la fonction d’un mandat. Les adresses du compte et de l’annuaire sont indépendantes. Un compte non administrateur requiert un membre existant. Un administrateur accepte un UUID de membre existant ou `null`, avec `null` par défaut à la création.
- Une adresse ou un membre peut être associé à un seul compte, comptes inactifs compris. Sur PATCH, un champ omis conserve sa valeur. Un `memberId: null` est une demande explicite de retrait du lien, autorisée uniquement si le compte résultant reste administrateur. Le service valide l’ensemble de l’identité résultante.
- Une modification effective de `email`, `role` ou `memberId` supprime toutes les sessions de la cible. Un changement de nom seul conserve les sessions. Les comparaisons utilisent les valeurs normalisées et les UUID canoniques.
- La désactivation conserve le compte, son profil, ses liens et son historique. Elle révoque les sessions et bloque la connexion. La réactivation requiert une nouvelle connexion. Les changements effectifs de statut purgent les sessions et la répétition du même statut est idempotente.

## Transactions et audit

Le service acquiert le verrou partagé de `runInCommitteeTransaction`, revalide la session et la capacité, puis relit les données pertinentes. Lorsqu’une mutation retire le rôle ou le statut actif d’un administrateur actif, le nombre d’administrateurs actifs est contrôlé sous ce même verrou. Le compte reste administrateur actif si la mutation aurait laissé le système sans administrateur. La règle s’applique aussi à l’acteur lui-même.

Les contrôles de disponibilité donnent des conflits métier prévisibles. Les contraintes SQL sur `accounts.email` et `accounts.member_id` protègent aussi les écritures concurrentes. Le changement, la révocation et l’audit utilisent le même client transactionnel. Un échec de l’audit annule les autres écritures. Une commande sans changement effectif conserve le compte et ses sessions et n’enregistre aucun événement.

`record(tx, event)` utilise le modèle `AuditEvent` et l’horodatage PostgreSQL. Chaque opération du tableau renseigne `actorAccountId`, `entityType: "account"` et `entityId` de la cible. Les codes suivent la convention du seed avec un verbe et un objet en majuscules. Les événements préexistants concernent les imports historiques.

| Opération            | Détails                                                              |
| -------------------- | -------------------------------------------------------------------- |
| `CREATE_ACCOUNT`     | `fields` pour les champs d’identité initialisés et `isActive: true`. |
| `UPDATE_ACCOUNT`     | `fields` pour les noms des champs d’identité effectivement modifiés. |
| `DEACTIVATE_ACCOUNT` | `{ "fields": ["isActive"], "isActive": false }`.                     |
| `REACTIVATE_ACCOUNT` | `{ "fields": ["isActive"], "isActive": true }`.                      |

Les détails contiennent seulement les clés décrites. Les valeurs d’identité et le mot de passe sont exclus. Les protections PostgreSQL append-only s’appliquent aux nouvelles lignes. [Fiche Audit Sprint 03](sprint03/SPEC_BACKEND_AUDIT.md)

## Codes d’erreur

| HTTP | Codes                                | Situations                                                                   |
| ---- | ------------------------------------ | ---------------------------------------------------------------------------- |
| 400  | `VALIDATION_ERROR`, `MALFORMED_JSON` | Paramètres, UUID, JSON, types, champs ou rattachement obligatoire invalides. |
| 401  | `UNAUTHENTICATED`                    | Session absente, expirée, inconnue, révoquée ou liée à un compte inactif.    |
| 403  | `FORBIDDEN`, `ORIGIN_FORBIDDEN`      | Capacité insuffisante ou origine non conforme.                               |
| 404  | `NOT_FOUND`                          | Compte cible ou membre associé introuvable.                                  |
| 409  | `ACCOUNT_EMAIL_CONFLICT`             | Cet e-mail est déjà utilisé.                                                 |
| 409  | `ACCOUNT_MEMBER_CONFLICT`            | Ce membre est déjà rattaché à un compte.                                     |
| 409  | `LAST_ACTIVE_ADMIN`                  | Au moins un administrateur actif doit subsister.                             |
| 413  | `PAYLOAD_TOO_LARGE`                  | Corps de plus de 16 Kio.                                                     |
| 415  | `UNSUPPORTED_MEDIA_TYPE`             | Type de contenu absent ou différent de `application/json`.                   |
| 500  | `INTERNAL_ERROR`                     | Échec inattendu avec message public générique.                               |
| 503  | `SERVICE_BUSY`                       | Saturation du hachage scrypt, avec `Retry-After` du socle.                   |

```json
{
  "error": {
    "code": "ACCOUNT_EMAIL_CONFLICT",
    "message": "Cet e-mail est déjà utilisé.",
    "requestId": "00c60b40-53ca-4376-9e05-7761a2800b2d"
  }
}
```

La validation peut ajouter `error.details` avec les chemins et types d’erreur. Les journaux techniques utilisent la référence de requête et la catégorie d’erreur.

## Recette Postman

Préparer une base PostgreSQL locale dédiée à la démonstration, `DATABASE_URL` et `APP_ORIGIN`. Depuis la racine, installer les dépendances, générer le client, appliquer les migrations avec `pnpm db:migrate:deploy`, charger les comptes via `pnpm db:seed` et démarrer `pnpm dev`. Renseigner `baseUrl` avec la valeur exacte de `APP_ORIGIN` et stocker `demoPassword` et `initialPassword` en variables privées Postman.

1. Envoyer `POST {{baseUrl}}/api/v1/auth/sign-in` avec `Origin: {{baseUrl}}`, `Content-Type: application/json` et `{"email":"admin@comite.test","password":"{{demoPassword}}"}`. Attendre `200` et laisser Postman conserver le cookie `comite_session` en HTTP ou `__Host-comite_session` en HTTPS.
2. Appeler `GET {{baseUrl}}/api/v1/accounts?page=1&pageSize=2`. Attendre `200`, deux comptes si la base en contient assez, et `page: { "number": 1, "size": 2, "total": … }`.
3. Envoyer `POST {{baseUrl}}/api/v1/accounts` avec le même cookie et les deux en-têtes de la connexion. Utiliser le corps de création ci-dessous, avec une adresse de recette inutilisée. Attendre `201`, `member: null` et `isActive: true`. Copier `data.id` dans `accountId`.
4. Appeler `GET {{baseUrl}}/api/v1/accounts/{{accountId}}`. Envoyer ensuite un PATCH sur le même chemin avec le JSON `{"firstName":"Anne"}`, le cookie, l’origine et le type JSON. Attendre `200` et vérifier que le prénom est le seul champ modifié. Une répétition du POST avec la même adresse renvoie `409 ACCOUNT_EMAIL_CONFLICT`.
5. Ouvrir une connexion distincte avec le compte créé pour vérifier le mot de passe initial. Conserver les sessions de l’administrateur et de la cible dans des gestionnaires de cookies séparés. Avec la session de l’administrateur initial, envoyer `PATCH {{baseUrl}}/api/v1/accounts/{{accountId}}/status` et `{"isActive":false}`. Attendre `200`, puis vérifier qu’un `GET /api/v1/me` avec l’ancien cookie et qu’une nouvelle connexion du compte désactivé renvoient `401`.
6. Répéter la désactivation et attendre `200`. Réactiver avec `{"isActive":true}` et attendre `200`. L’ancien cookie renvoie encore `401`. Une nouvelle connexion de ce compte renvoie `200`.
7. Essayer de désactiver le seul administrateur actif dans un environnement où il en reste exactement un. Attendre `409 LAST_ACTIVE_ADMIN`. Vérifier aussi qu’un PATCH sans `Origin` renvoie `403 ORIGIN_FORBIDDEN` et que la liste appelée avec le cookie d’un `MEMBER` renvoie `403 FORBIDDEN`.

```json
{
  "firstName": "Jeanne",
  "lastName": "Martin",
  "email": "jeanne.martin@example.test",
  "role": "ADMIN",
  "password": "{{initialPassword}}"
}
```

## Raccordement frontend

- Réutiliser les appels de même origine et le cookie existant. Pour la liste, le futur client doit exposer `data` et `page` du JSON. Aujourd’hui `apiRequest` retourne seulement `body.data`. La forme de l’adaptation du client reste à choisir lors du raccordement.
- Utiliser `GET /api/v1/members` et ses UUID pour le sélecteur de rattachement. Mapper les rôles Prisma aux libellés affichés. Le siège et le mandat restent des données d’annuaire indépendantes.
- Réserver le mot de passe à la création et utiliser `/status` pour l’activation. Après un changement effectif de l’e-mail, du rôle, du lien membre ou du statut de son propre compte, le prochain appel protégé peut demander une nouvelle connexion. Le code `LAST_ACTIVE_ADMIN` permet une erreur ciblée dans l’interface.
- La simulation locale expose une suppression et ne gère pas le mot de passe de création. Le contrat serveur prévoit une désactivation conservant l’historique et un mot de passe initial à la création. `Demande_API_Profil_et_Comptes.md` est absent de l’arbre Git.

## Vérifications automatisées

Les suites backend provisionnent une base dédiée par fichier de tests avec `tests/database/environment.ts`, rejouent les migrations et exécutent le seed. La suite Comptes vérifie les droits des cinq rôles, les sessions et origines, les DTO, le tri et le total, le rattachement, le hachage, les trois conflits métier, les révocations, les commandes sans effet et l’atomicité de l’audit. La suite BDD vérifie aussi les contraintes et protections historiques. [Prérequis PostgreSQL isolé](../database/TESTS_BDD.md)

```bash
pnpm db:validate
pnpm db:generate
pnpm typecheck
pnpm lint
pnpm test:backend
pnpm db:test
pnpm build
```

| Suite exécutée sur PostgreSQL 18 isolé                           | Réussis | Échecs | Ignorés |
| ---------------------------------------------------------------- | ------: | -----: | ------: |
| `pnpm test:backend` — Comptes                                    |      31 |      0 |       0 |
| `pnpm test:backend` — Authentification, Comité et Profil         |      70 |      0 |       0 |
| `pnpm db:test` — migrations, seed, contraintes et historique SQL |      27 |      0 |       0 |

La validation du schéma, la génération du client, le contrôle TypeScript, ESLint, Prettier et le build de production ont réussi. La recette Postman décrit les résultats attendus et reste à exécuter manuellement.
