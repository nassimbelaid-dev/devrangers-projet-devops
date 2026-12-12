# Semaine 01 · Backend du profil personnel

**Responsable proposé** — Personne 1, avec le module Comptes. Livrer la lecture et l’enregistrement du profil complémentaire dans PostgreSQL pour le formulaire **Mon profil**. Le raccordement de l’écran est pris en charge séparément.

## Règles métier

- Tout compte actif et authentifié possède la capacité `profile.self`. Il lit et modifie uniquement son profil, y compris s’il a le rôle `ADMIN`. Le service utilise `actor.accountId` issu de la session.
- Le nom, le prénom et l’e-mail de connexion affichés à l’écran continuent de provenir de `GET /api/v1/me`. L’écriture porte uniquement sur le téléphone, la fonction, le service et la bio.
- Si aucune ligne de profil n’existe, la lecture renvoie les quatre champs à `null`. La première écriture crée un profil, avec un seul enregistrement par compte.
- Un champ absent du `PATCH` conserve sa valeur. Un champ à `null` est effacé. Pour vider tout le formulaire, envoyer les quatre champs à `null`.

## Routes et données

| Méthode et route           | Entrée                                       | Résultat                                                                                                       |
| -------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/me/profile`   | Cookie de session                            | `200`, `{ "data": { "phone": null, "position": null, "department": null, "bio": null } }` pour un profil vide. |
| `PATCH /api/v1/me/profile` | Objet JSON avec au moins un champ ci-dessous | `200`, profil complet après enregistrement, sous la clé `data`.                                                |

| Champ        | Type             | Limite         |
| ------------ | ---------------- | -------------- |
| `phone`      | Chaîne ou `null` | 30 caractères  |
| `position`   | Chaîne ou `null` | 100 caractères |
| `department` | Chaîne ou `null` | 150 caractères |
| `bio`        | Chaîne ou `null` | 500 caractères |

Exemple de corps pour enregistrer un téléphone et effacer la bio.

```json
{
  "phone": "+213 555 00 00 00",
  "bio": null
}
```

Le schéma Zod strict rejette les champs inconnus, dont `id`, `accountId`, `firstName`, `lastName` et `email`, les valeurs de type incorrect et le `PATCH` vide. Les erreurs utilisent l’enveloppe existante `{ error: { code, message, requestId } }`. Prévoir `400` pour une entrée invalide, `401` pour une session absente, expirée, révoquée ou liée à un compte inactif et `403` pour une origine d’écriture refusée. `GET` sans ligne de profil reste un succès.

## Implémentation backend

- Créer le Route Handler dans `src/app/api/v1/me/profile/route.ts`, puis le DTO, le service et le repository du profil dans `backend/modules/profile/`. Réutiliser `protectedHandler`, le cookie de session et le contrôle d’origine `APP_ORIGIN`. Le `PATCH` utilise `Content-Type: application/json`.
- Lire `AccountProfile` par sa clé unique `accountId`. Réutiliser le modèle et la migration existants. Faire un upsert atomique sur cette clé et construire la mise à jour à partir des seuls champs transmis. Revalider l’acteur avant la mutation dans la transaction selon le socle du dépôt.
- Retourner la projection des quatre champs éditables. Les réponses et journaux évitent d’exposer les valeurs de profil d’un tiers.

## Recette à livrer

Placer les tests d’intégration dans `backend/tests/` et les exécuter sur la base de test isolée avec `pnpm test:backend`. [Configuration de la base de test](../database/TESTS_BDD.md)

- Avec un compte du seed, lire un profil vide, enregistrer des valeurs puis les relire avec une autre session du même compte.
- Mettre à jour un champ seul, vérifier que les autres restent intacts, puis effacer un champ avec `null`. Tester aussi la création concurrente du premier profil et vérifier qu’une seule ligne existe.
- Rejeter un corps vide, un champ trop long et un identifiant injecté. Vérifier qu’un autre compte lit son propre profil et qu’une session expirée ou révoquée reçoit `401`.
- Transmettre les deux routes, le DTO exact et un exemple de requête et de réponse pour le raccordement.

[Demande d’API Profil et Comptes](Demande_API_Profil_et_Comptes.md) · [Règles MET-01](../database/REGLES_INTEGRITE.md#41-comptes-annuaire-et-mandats) · [Socle d’authentification](../AUTH_BACKEND.md) · [Schéma Prisma](../../prisma/schema.prisma)
