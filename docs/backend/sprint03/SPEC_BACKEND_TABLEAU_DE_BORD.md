# Sprint 03 · Backend du tableau de bord

**Responsable proposé** — Personne 2, avec les Procès-verbaux et archives. Livrer l’aperçu calculé pour le compte connecté en réutilisant les lectures autorisées des domaines et la synthèse fournie par Notifications.

## Règles métier et accès

- Chaque compte actif reçoit une projection issue des mêmes politiques que les écrans sources. Appliquer le périmètre avant de sélectionner, compter et limiter chaque collection. Un compte `ADMIN` reste soumis aux droits de chaque domaine. Pour `MEMBER`, les actions sont limitées à sa propre affectation.
- Compter toutes les prochaines réunions planifiées accessibles puis fournir les trois premières, triées par date, heure et UUID. Prendre la date civile de référence dans `Africa/Algiers`. Le prototype inclut les réunions planifiées du jour. Confirmer si les réunions planifiées dont l’heure de début est déjà passée ce jour doivent être écartées.
- Compter les membres distincts disposant d’un mandat couvrant la date de référence, bornes inclusives, selon le périmètre annuaire. Compter les actions par statut, les décisions par issue métier et les notifications non lues de la boîte personnelle. Une décision bloquée faute de quorum reste `PENDING`.
- Les extraits d’échéances concernent les actions hors `DONE` triées par échéance puis UUID. Le retard reprend la règle Actions à la fin du jour civil à Alger. Les avis récents et le compteur non lu utilisent la même synthèse que la cloche.

## Route et données

| Méthode et route                 | Entrée                                               | Résultat                                            |
| -------------------------------- | ---------------------------------------------------- | --------------------------------------------------- |
| `GET /api/v1/dashboard/overview` | Cookie de session, sans identifiant de compte fourni | `200`, aperçu avec compteurs et extraits autorisés. |

Exemple de réponse proposé pour un compte dont toutes les vues sont vides.

```json
{
  "data": {
    "meetings": { "upcomingTotal": 0, "upcoming": [] },
    "members": { "activeTotal": 0 },
    "actions": {
      "total": 0,
      "byStatus": { "TODO": 0, "IN_PROGRESS": 0, "DONE": 0 },
      "upcomingDeadlines": []
    },
    "decisions": {
      "total": 0,
      "byStatus": { "PENDING": 0, "ADOPTED": 0, "REJECTED": 0 }
    },
    "notifications": { "unreadCount": 0, "recent": [] }
  }
}
```

- Les cartes réutilisent les résumés autorisés des domaines. Pour une réunion, fournir UUID, titre, jour et heure, et salle selon droits. Une échéance affiche UUID, titre, date civile, statut, responsable autorisé et `overdue`. Proposer quatre échéances, comme le prototype, et valider la taille de l’extrait récent avec Notifications. L’UI peut présenter les actions ouvertes en additionnant `TODO` et `IN_PROGRESS`.
- Les codes d’état suivent les enums et l’interface traduit les libellés. Les erreurs utilisent l’enveloppe du socle, dont `401` pour une session invalide. Un périmètre vide retourne des zéros et des listes vides. Préserver `Cache-Control: private, no-store`.

## Implémentation backend

- Créer `backend/modules/dashboard/` et le handler de lecture sous `src/app/api/v1/dashboard/overview/`. Utiliser `protectedHandler` et l’acteur serveur. Mutualiser les politiques et projections Réunions, Comité, Actions, Décisions et Notifications au niveau service/repository.
- Prendre une référence temporelle unique et une vue de lecture cohérente pour les totaux et extraits. Calculer les agrégats à partir des données autorisées avant les limites. La consultation utilise PostgreSQL sans table dédiée ni verrou global d’écriture. Exclure les données privées qui ne sont pas nécessaires aux cartes.
- Coordonner la forme de `notifications` avec la personne 1 et remplacer les données statiques de l’écran lors du raccordement. Confirmer avec le frontend les bornes des extraits, les indicateurs de navigation et les périmètres encore ouverts du Comité et des modules liés.

## Recette à livrer

- Comparer l’aperçu aux listes sources pour les cinq rôles, notamment un membre titulaire, un suppléant, un compte sans invitation et un administrateur sans périmètre métier global.
- Tester plus de trois réunions accessibles et plusieurs inaccessibles, mandats à leurs bornes, actions d’un autre membre, échéances à la limite du jour et décisions sans quorum. Vérifier l’accord entre cloche et tableau de bord après lecture, archivage et retrait d’une notification.
- Exécuter `pnpm test:backend` sur la base isolée. Remettre DTO, exemple avec des données, droits par collection et codes d’erreur. [Base de test](../../database/TESTS_BDD.md)

[Réunions](../SPEC_BACKEND_REUNIONS.md) · [Comité](../COMMITTEE_BACKEND.md) · [Actions](../sprint01/SPEC_BACKEND_ACTIONS.md) · [Notifications](SPEC_BACKEND_NOTIFICATIONS.md) · [Architecture du tableau de bord](../../ARCHITECTURE_BACKEND.md#36-archives-et-tableau-de-bord) · [Données du prototype](../../../src/features/dashboard/dashboard-data.ts)
