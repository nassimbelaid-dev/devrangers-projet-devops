# Demande backend · Profil personnel et administration des comptes

L’authentification est déjà intégrée au frontend. `GET /api/v1/me` fournit l’identité et les capacités nécessaires à la session. Le formulaire **Mon profil** enregistre encore les informations complémentaires dans le navigateur, et l’écran **Comptes** utilise des données simulées. Les routes ci-dessous permettront de connecter ces deux écrans à PostgreSQL.

## Routes proposées

| Méthode et route                    | Accès                 | Résultat                                               |
| ----------------------------------- | --------------------- | ------------------------------------------------------ |
| `GET /api/v1/me/profile`            | `profile.self`        | `200`, informations complémentaires du compte connecté |
| `PATCH /api/v1/me/profile`          | `profile.self`        | `200`, profil après mise à jour                        |
| `GET /api/v1/accounts`              | `accounts.administer` | `200`, liste paginée des comptes                       |
| `GET /api/v1/accounts/:id`          | `accounts.administer` | `200`, détail du compte                                |
| `POST /api/v1/accounts`             | `accounts.administer` | `201`, compte créé                                     |
| `PATCH /api/v1/accounts/:id`        | `accounts.administer` | `200`, compte modifié                                  |
| `PATCH /api/v1/accounts/:id/status` | `accounts.administer` | `200`, compte activé ou désactivé                      |

Utiliser le cookie de session et les enveloppes existantes `{ "data": ... }` et `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`. Les écritures acceptent un objet JSON strict et passent par le contrôle d’origine existant. Les identifiants `:id` sont des UUID.

## Profil personnel

Lire et écrire dans `account_profiles` en utilisant l’identifiant de compte issu de la session. À la lecture, retourner les quatre champs ci-dessous. Si aucune ligne de profil n’existe, renvoyer `200` avec les quatre valeurs à `null`. La première mise à jour peut créer la ligne à partir de l’unique `account_id`.

| Champ        | Type             | Limite proposée, alignée sur le formulaire |
| ------------ | ---------------- | ------------------------------------------ |
| `phone`      | `string \| null` | 30 caractères                              |
| `position`   | `string \| null` | 100 caractères                             |
| `department` | `string \| null` | 150 caractères                             |
| `bio`        | `string \| null` | 500 caractères                             |

Le `PATCH` accepte au moins un de ces champs. Une propriété omise conserve sa valeur. La valeur `null` efface le champ. Le frontend peut envoyer `null` quand le formulaire est vidé. Les noms, prénoms et e-mails affichés en lecture seule continuent de provenir de `GET /api/v1/me`. Les surcharges `firstName`, `lastName` et `contactEmail` prévues dans `account_profiles` peuvent faire l’objet d’une évolution distincte.

Exemple de modification partielle.

```json
{
  "phone": "+213 555 00 00 00",
  "bio": null
}
```

## Administration des comptes

### Lecture et création

- La liste et le détail retournent `id`, `firstName`, `lastName`, `email`, `role`, `isActive` et `member` sous la forme `{ id, fullName }` ou `null`. La liste propose `page` à partir de 1 et `pageSize` avec 25 par défaut et 100 au maximum. Appliquer un tri stable avec l’UUID comme dernier critère. La réponse suit la convention `{ "data": [...], "page": { "number": 1, "size": 25, "total": 0 } }`.
- À la création, accepter `firstName`, `lastName`, `email`, `role`, `password` et `memberId` selon le rôle. Le compte est actif à la création. Normaliser l’e-mail en supprimant les espaces aux extrémités et en le passant en minuscules.
- Utiliser l’énumération Prisma `ADMIN`, `PRESIDENT`, `SECRETARY`, `ARCHIVIST`, `MEMBER`. Un compte autre qu’`ADMIN` doit être lié à un membre existant. Un même membre peut être lié à un seul compte.
- Hacher le mot de passe avec le service scrypt existant avant la transaction d’écriture. Le DTO de réponse et l’audit contiennent uniquement les champs nécessaires. Exclure les mots de passe, les empreintes et les jetons des réponses et des journaux. La politique du mot de passe initial et sa transmission restent à confirmer.

### Modification et état

Le `PATCH /api/v1/accounts/:id` accepte une modification partielle de `firstName`, `lastName`, `email`, `role` ou `memberId`. Valider les règles sur le compte résultant. Une valeur `memberId: null` est possible lorsque le rôle résultant est `ADMIN`. Le changement de mot de passe relève d’un parcours dédié.

Pour l’état du compte, je propose un seul endpoint `PATCH /api/v1/accounts/:id/status`. Il reçoit `{ "isActive": false }` pour désactiver ou `{ "isActive": true }` pour activer. Renvoyer le DTO du compte en `200`. Répéter une demande pour un état déjà appliqué retourne le même état, avec un seul événement d’audit pour le changement effectif.

- Garantir qu’il reste au moins un administrateur actif après une désactivation ou un changement de rôle, y compris lors de deux demandes simultanées.
- Révoquer toutes les sessions du compte lors de sa désactivation et après un changement effectif de rôle, de lien membre ou d’e-mail de connexion. La réactivation nécessite une nouvelle connexion et conserve l’historique du compte.
- Réutiliser `protectedHandler`, `runInCommitteeTransaction`, `revalidateActor` et `revokeSessions`. Appliquer la mise à jour, la révocation éventuelle et l’audit des modifications administratives dans la même transaction. Pour l’audit, conserver l’acteur, le compte cible et les champs concernés.

## Erreurs et critères de recette

| Statut | Cas attendu                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------ |
| `400`  | UUID, pagination, JSON ou données invalides, champ inconnu, `PATCH` vide, membre requis absent   |
| `401`  | Session absente, révoquée ou expirée, ou compte appelant désactivé                               |
| `403`  | Capacité insuffisante ou origine d’écriture refusée                                              |
| `404`  | Compte cible introuvable ou membre associé inexistant                                            |
| `409`  | E-mail déjà utilisé, membre déjà lié ou opération qui retirerait le dernier administrateur actif |

- Un utilisateur connecté peut enregistrer et relire ses quatre champs sur un autre navigateur. Il peut effacer un champ et l’envoi d’un identifiant de tiers est rejeté.
- Un compte sans capacité d’administration reçoit `403` sur chacune des routes Comptes, en lecture comme en écriture.
- Un administrateur peut créer un compte, consulter son détail, le modifier, le désactiver et le réactiver. Les erreurs de doublon et de liaison s’affichent avec un code exploitable côté frontend.
- Après la désactivation, l’ancienne session donne `401` sur `/me` et le compte ne peut plus se connecter. Après réactivation, une nouvelle connexion fonctionne et l’ancien cookie reste rejeté.
- Deux demandes concurrentes de désactivation ou de changement de rôle ne peuvent laisser le système sans administrateur actif.

Merci de confirmer le contrat retenu, notamment le chemin de la route d’état, les codes métier des réponses `409` et la procédure de remise du mot de passe initial. Le frontend pourra alors brancher **Mon profil** et **Comptes** sur ces routes.

Références du projet. [Authentification backend](../AUTH_BACKEND.md) · [Architecture backend, section 6](../ARCHITECTURE_BACKEND.md) · [Règles d’intégrité MET-01 et MET-02](../database/REGLES_INTEGRITE.md) · [Intégration frontend](../integration/Integration_Frontend_Backend_Authentification.md)
