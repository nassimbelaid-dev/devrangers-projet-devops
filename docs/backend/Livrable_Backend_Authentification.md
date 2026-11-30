# **<u>Authentification serveur</u>**

## **Backend auth et tests**

### **1. Résumé**

- Un utilisateur se connecte avec son compte PostgreSQL ; le serveur crée une **session sécurisée** (cookie) et vérifie son **rôle à chaque requête** .

- • **3 routes API** , **5 rôles** et **19 capacités** définis à un seul endroit, et des briques réutilisables par les autres modules.

- **31 tests automatisés** sur une base dédiée, plus une collection Postman et une documentation.

### **2. Ce qui a été réalisé**

| **Fonctionnalité** | **Détail**                                                                                                           |
| ------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Connexion          | Vérifie l’e-mail et le mot de passe (hash scrypt du seed), refuse les<br>comptes inactifs, crée une session de 12 h. |
| Session            | Jeton aléatoire dans un cookieHttpOnly. Seule son empreinte SHA-256<br>est stockée en base.                          |
| Identité (/me)     | Retourne l’utilisateur, son rôle, son membre associé et ses capacités.                                               |
| Déconnexion        | Supprime la session en base et efface le cookie.                                                                     |
| Permissions        | Capacités par rôle centralisées ; contrôle toujours fait côté serveur.                                               |
| Anti-abus          | Blocage après 5 échecs de connexion ; contrôle de l’origine des<br>requêtes.                                         |
| Maintenance        | Tâche de purge des sessions expirées (pnpm jobs:maintenance).                                                        |

### **3. Fonctionnement**

**1.** Le client envoie e-mail et mot de passe à POST /api/v1/auth/sign-in.

**2.** Le serveur vérifie le mot de passe, crée la session et renvoie le cookie comite_session.

**page** 1

**3.** À chaque requête, le serveur relit la session et le compte en base : un compte désactivé est refusé immédiatement.

**4.** Il compare le rôle aux capacités exigées par la route (403 si le rôle n’a pas le droit).

**5.** POST /api/v1/auth/sign-out supprime la session.

### **4. Routes**

| **Route**                  | **Accès** | **Réponses**                                                           |
| -------------------------- | --------- | ---------------------------------------------------------------------- |
| POST /api/v1/auth/sign-in  | Public    | 200 + cookie · 401 identifiants<br>incorrects · 429 trop de tentatives |
| GET /api/v1/me             | Connecté  | 200 identité et capacités · 401 sans<br>session                        |
| POST /api/v1/auth/sign-out | Public    | 204 · cookie effacé (opération<br>idempotente)                         |

### **5. Sécurité**

- Aucun mot de passe ni jeton dans les réponses : le jeton n’existe que dans le cookie.

- Même message d’erreur pour mot de passe faux, compte inconnu ou compte inactif.

- Cookie HttpOnly et SameSite=Lax ; Secure et préfixe \_\_Host- en HTTPS.

- Écritures acceptées seulement depuis l’origine configurée (APP_ORIGIN).

- Corps JSON limité à 16 Kio et validé strictement (Zod).

- L’identité vient toujours de la session, jamais de ce que le client envoie.

### **6. Rôles et permissions**

| **Rôle**       | **Peut principalement**                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Administrateur | Gérer comptes, membres et mandats ; consulter l’audit. Ne conduit pas<br>les réunions et ne vote pas.                    |
| Président      | Valider l’ordre du jour, démarrer et clôturer la réunion, gérer décisions et<br>scrutins, relire et signer le PV, voter. |

**page** 2

| **Rôle**   | **Peut principalement**                                                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Secrétaire | Planifier et convoquer, gérer les présences, déposer les documents,<br>rédiger et soumettre le PV, gérer les actions, voter. |
| Archiviste | Archiver les PV, décisions et documents.                                                                                     |
| Membre     | Proposer des points, voter, mettre à jour ses propres actions.                                                               |

Le suppléant est un membre : son droit de vote dépend de son mandat et sera vérifié par le module des scrutins.

### **7. Organisation du code**

| **Couche**  | **Contenu**                                                                   |
| ----------- | ----------------------------------------------------------------------------- |
| Routes      | src/app/api/v1: sign-in, sign-out, me (transport HTTP uniquement).            |
| Handlers    | backend/http: origine, corps JSON, authentification, rôle.                    |
| Service     | auth.service.ts: connexion, session, révocation.                              |
| Repository  | auth.repository.ts: requêtes Prisma.                                          |
| Sécurité    | password.ts,session.ts,permissions.ts,rate-limit.ts.                          |
| Transverse  | backend/config,backend/shared,backend/db(transaction commune<br>avec verrou). |
| Maintenance | backend/jobs/maintenance.ts.                                                  |

Les autres modules réutilisent protectedHandler, requireActor, requireCapability, revalidateActor et revokeSessions.

**page** 3

### **8. Tests**

**31 tests** (backend/tests/auth.test.ts), lancés avec pnpm test:backend. Ils s’exécutent sur une base PostgreSQL vierge et dédiée, avec les migrations et le seed, sans jamais toucher à la base de développement. Résultat attendu : 31 tests réussis.

| **Domaine**          | **Vérifié**                                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Mots de passe        | Compatibilité avec le hash du seed ; hash invalide refusé.                                                                                    |
| Connexion            | Cookie sécurisé, session hachée, réponses identiques en cas<br>d’échec, validation, origine, limite de tentatives, connexions<br>simultanées. |
| Utilisateur connecté | 401 sans session, session expirée, compte désactivé.                                                                                          |
| Déconnexion          | Session supprimée, jeton inutilisable ensuite, opération<br>idempotente.                                                                      |
| Maintenance          | Révocation des sessions d’un compte, purge des sessions expirées.                                                                             |
| Rôles                | Rôle et capacités des 7 comptes de démonstration ; refus 403 pour<br>un rôle non autorisé.                                                    |
| Cookie HTTPS         | Préfixe\_\_Host-et attributSecure.                                                                                                            |

**Tests manuels :** collection Postman (22 requêtes) et appels curl ; la séquence connexion, /me, déconnexion, /me donne bien 200, 200, 204, 401.

#### **9. Limites et points à confirmer**

- **Décisions :** réservées au président (matrice d’architecture) ou aussi au secrétaire (document des rôles) ? À confirmer.

- **Limite de tentatives :** gardée en mémoire, remise à zéro au redémarrage ; suffisante pour une seule instance.

- **Frontend :** il utilise encore la connexion statique ; le branchement reste à faire.

- **Mot de passe :** changement et réinitialisation prévus avec la gestion des comptes.

**page** 4
