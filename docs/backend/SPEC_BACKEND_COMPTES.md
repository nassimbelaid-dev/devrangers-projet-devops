# Semaine 01 · Backend de l’administration des comptes

**Responsable proposé** — Personne 1, avec le module Profil. Livrer les opérations administratives sur les comptes PostgreSQL utilisés par l’authentification. Le raccordement de l’écran **Utilisateurs** est pris en charge séparément.

## Règles métier

- Seul le rôle `ADMIN` actif possède la capacité `accounts.administer` et peut lister, consulter, créer, modifier, activer et désactiver les comptes.
- Un compte hors `ADMIN` est obligatoirement lié à un membre existant. Un compte `ADMIN` peut avoir `memberId: null`. Un membre ne peut être lié qu’à un seul compte, même désactivé. Le rôle de connexion est indépendant de la fonction de mandat. L’e-mail de compte et celui de l’annuaire sont indépendants.
- Normaliser l’e-mail de connexion par retrait des espaces périphériques puis conversion en minuscules. Valider son format et son unicité au sein des comptes. À la création, le compte est actif.
- La désactivation conserve la ligne et l’historique. Elle révoque toutes les sessions du compte et bloque la connexion. Un changement effectif de rôle, de lien membre ou d’e-mail de connexion révoque aussi toutes ses sessions. La réactivation exige une nouvelle connexion.
- Au moins un administrateur actif doit rester après chaque mutation, y compris lors de deux demandes simultanées. Le changement d’état vers une valeur déjà appliquée renvoie le compte avec son état actuel et conserve un seul événement d’audit par changement effectif.

## Routes et données

| Méthode et route                     | Entrée                                                                           | Résultat                            |
| ------------------------------------ | -------------------------------------------------------------------------------- | ----------------------------------- |
| `GET /api/v1/accounts`               | `page` et `pageSize` facultatifs                                                 | `200`, liste paginée.               |
| `GET /api/v1/accounts/{id}`          | UUID du compte                                                                   | `200`, compte.                      |
| `POST /api/v1/accounts`              | `firstName`, `lastName`, `email`, `role`, `password` et `memberId` selon le rôle | `201`, compte créé.                 |
| `PATCH /api/v1/accounts/{id}`        | Au moins un champ parmi `firstName`, `lastName`, `email`, `role` et `memberId`   | `200`, compte après modification.   |
| `PATCH /api/v1/accounts/{id}/status` | `{ "isActive": false }` pour désactiver, ou `true` pour réactiver                | `200`, compte avec l’état appliqué. |

Le DTO contient `id`, `firstName`, `lastName`, `email`, `role`, `isActive` et `member` sous la forme `{ id, fullName }` ou `null`. Les rôles acceptés sont `ADMIN`, `PRESIDENT`, `SECRETARY`, `ARCHIVIST` et `MEMBER`. Le `PATCH` valide l’ensemble du compte résultant, même si le corps change seulement son rôle ou son lien membre. Les champs omis gardent leur valeur. Le frontend peut utiliser l’API existante `GET /api/v1/members` pour choisir un membre.

Les ressources sont enveloppées dans `{ "data": ... }`. La liste suit le contrat proposé `{ "data": [], "page": { "number": 1, "size": 25, "total": 0 } }`, avec `page >= 1`, `pageSize` entre 1 et 100 et un tri stable par nom, prénom puis UUID. Vérifier la forme réelle de la réponse dans un test de route, car le handler JSON actuel enveloppe son champ `data` automatiquement. Signaler cette forme pour le raccordement, puisque le client `apiRequest` actuel retourne seulement `body.data`.

| HTTP  | Cas à traiter                                                                                                                                                                                                 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400` | UUID, filtre ou champ invalide, JSON mal formé, `PATCH` vide ou membre requis absent.                                                                                                                         |
| `401` | Session absente, expirée, révoquée ou compte appelant désactivé.                                                                                                                                              |
| `403` | Capacité insuffisante ou origine d’écriture refusée.                                                                                                                                                          |
| `404` | Compte cible ou membre fourni introuvable.                                                                                                                                                                    |
| `409` | E-mail déjà utilisé, membre déjà rattaché ou dernier administrateur actif. Codes à confirmer pour le frontend, proposés ici comme `ACCOUNT_EMAIL_CONFLICT`, `ACCOUNT_MEMBER_CONFLICT` et `LAST_ACTIVE_ADMIN`. |

## Implémentation backend

- Utiliser `backend/modules/accounts/` pour les schémas Zod stricts, le service et le repository, avec des Route Handlers sous `src/app/api/v1/accounts/`. Réutiliser `Account`, `AccountSession` et `AuditEvent` avec Prisma. Projeter uniquement le DTO public.
- Utiliser `protectedHandler` avec `accounts.administer`. Contrôler le cookie et l’origine des écritures, requérir le JSON et rejeter les champs inconnus. Valider et hacher le mot de passe initial via `hashPassword` avant d’ouvrir la transaction d’écriture. Respecter le plafond existant de 1 024 octets. Les mots de passe, empreintes et jetons restent exclus des DTO, journaux et événements d’audit.
- Dans `runInCommitteeTransaction`, revalider l’acteur, relire le compte cible, contrôler les contraintes et le dernier administrateur, puis enregistrer la modification, appeler `revokeSessions` si nécessaire et ajouter l’événement `AuditEvent` dans la même transaction. Utiliser les contraintes SQL pour garantir les unicités en cas de concurrence et convertir leurs erreurs en réponses métier. Tracer l’acteur, le compte cible, l’opération, l’instant et les noms des champs concernés.
- Le contrat reprend la route `/status` proposée dans la demande d’API initiale. Les codes métier `409` et la procédure de choix et de remise du mot de passe initial restent à confirmer avec la personne qui raccorde le frontend. Les changements et réinitialisations de mot de passe relèvent d’un parcours dédié.

## Recette à livrer

Placer les tests d’intégration dans `backend/tests/` et les exécuter sur la base de test isolée avec `pnpm test:backend`. [Configuration de la base de test](../database/TESTS_BDD.md)

- Tester le refus des cinq routes pour les rôles hors `ADMIN`, et la pagination et le cycle complet de création, modification, désactivation et réactivation avec un administrateur.
- Couvrir l’e-mail déjà pris après normalisation, le membre absent, le membre déjà rattaché, le rôle non administrateur sans membre et le retrait du rôle du dernier administrateur actif.
- Rejouer deux demandes concurrentes qui tentent de retirer les derniers administrateurs. Vérifier que l’invariant tient et qu’un ancien cookie reçoit `401` après révocation, même après réactivation.
- Vérifier l’idempotence du changement d’état et le contenu minimal de l’audit. Transmettre les DTO, les exemples et les codes d’erreur exacts.

[Demande d’API Profil et Comptes](Demande_API_Profil_et_Comptes.md) · [Règles MET-01, MET-02 et MET-30](../database/REGLES_INTEGRITE.md) · [Service de session existant](../../backend/modules/auth/auth.service.ts) · [Schéma Prisma](../../prisma/schema.prisma)
