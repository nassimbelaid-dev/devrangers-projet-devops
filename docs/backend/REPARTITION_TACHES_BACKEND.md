# Répartition des tâches backend

Ce planning propose **trois semaines de quatre modules backend**, avec deux modules par personne chaque semaine. Tu prends en charge la liaison frontend–backend au fil des livraisons. Les deux personnes s’appuient sur l’authentification, les permissions et l’annuaire déjà disponibles.

## Semaine 01 — Identité et préparation des séances

| Responsable | Module                         | À livrer                                                                                                                                                                                             |
| ----------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personne 1  | **Profil personnel**           | `GET` et `PATCH /api/v1/me/profile` pour lire, modifier et effacer les champs complémentaires du compte connecté.                                                                                    |
| Personne 1  | **Administration des comptes** | `/api/v1/accounts` pour lister, créer, modifier et lier les comptes à l’annuaire. Gérer l’activation, la désactivation, la révocation des sessions et la protection du dernier administrateur actif. |
| Personne 2  | **Réunions et présences**      | `/api/v1/meetings` pour planifier les séances, gérer les participants à partir de leurs mandats et enregistrer convocations, annulation, démarrage, présences et clôture.                            |
| Personne 2  | **Ordre du jour**              | Gérer les propositions, la validation, le rejet motivé et l’ordre des points validés. Fournir le même agenda officiel aux écrans Réunions et Ordre du jour.                                          |

Les comptes et mandats du seed permettent de commencer les réunions pendant le développement de l’administration des comptes. Les mutations produisent dès cette semaine les traces d’audit et les notifications nécessaires, notamment pour les convocations. La clôture de séance sera vérifiée avec de vrais scrutins en semaine 02. [Contrat Profil et Comptes](Demande_API_Profil_et_Comptes.md)

## Semaine 02 — Délibérations et suivi des séances

| Responsable | Module                    | À livrer                                                                                                                                                                                                |
| ----------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personne 1  | **Décisions**             | `/api/v1/decisions` et création depuis une réunion. Restituer le statut définitif calculé lors de la clôture du scrutin.                                                                                |
| Personne 1  | **Scrutins et résultats** | `/api/v1/ballots` pour ouvrir un scrutin, gérer le vote individuel et enregistrer le résultat de la clôture à partir des mandats et des présences.                                                      |
| Personne 2  | **Actions et Kanban**     | `/api/v1/actions` pour affecter une action, gérer son échéance, son statut et sa position. Permettre de la lier à une décision adoptée.                                                                 |
| Personne 2  | **Documents et fichiers** | `/api/v1/documents` et `/api/v1/files/{id}/content` pour gérer la bibliothèque, les versions et les téléchargements autorisés. Réutiliser le stockage privé pour les pièces jointes de l’ordre du jour. |

La personne 1 partage dès le début de semaine le contrat d’une décision adoptée. La personne 2 peut ainsi avancer sur les actions avant que le parcours de vote soit complet.

## Semaine 03 — PV et consultation des données

| Responsable | Module                         | À livrer                                                                                                                                                                    |
| ----------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personne 1  | **Notifications**              | `/api/v1/notifications` et sa synthèse pour la cloche. Gérer la lecture, l’archivage et les rappels dans la tâche serveur.                                                  |
| Personne 1  | **Journal d’audit**            | `/api/v1/audit-events` pour la lecture filtrée et paginée par les administrateurs. Vérifier les traces des mutations livrées, y compris celles du comité.                   |
| Personne 2  | **Procès-verbaux et archives** | `/api/v1/minutes` pour le brouillon, la soumission, le retour et la signature. Livrer l’archivage et la consultation des documents, décisions et PV via `/api/v1/archives`. |
| Personne 2  | **Tableau de bord**            | `/api/v1/dashboard/overview` pour les compteurs et les listes calculés à partir des données accessibles à l’utilisateur.                                                    |

Le PV s’appuie sur la réunion, les présences, l’agenda, les résultats et les actions des deux premières semaines. La personne 1 fournit la synthèse des notifications à la personne 2 pour le compteur du tableau de bord.

## Livrables à transmettre pour la liaison frontend

À chaque livraison, la personne responsable te transmet les routes et DTO, les droits par opération, les codes d’erreur et un exemple de requête et de réponse. Les tests backend vérifient les cas métier et les accès. Tu peux raccorder un écran dès que son contrat est prêt.

[Architecture métier et routes prévues](../ARCHITECTURE_BACKEND.md) · [État des intégrations frontend–backend](../integration/ETAT_RACCORDEMENT_FRONTEND_BACKEND.md)
