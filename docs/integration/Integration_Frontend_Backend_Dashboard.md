# Intégration frontend-backend du tableau de bord

## Modifications

- Le tableau de bord utilise `GET /api/v1/dashboard/overview` via `src/lib/api/dashboard.ts` et le client HTTP authentifié existant. Les listes et compteurs sont calculés dans PostgreSQL au cours d’une même transaction de lecture. Le chargement et les erreurs utilisent les retours visuels existants.
- Les cartes reprennent les réunions planifiées accessibles, les actions et échéances visibles, les décisions dans le périmètre des réunions, les notifications personnelles et le total des membres disposant d’un mandat actif. L’indicateur « Actions à suivre » additionne les statuts à faire et en cours. Les statuts des décisions et le retard des échéances restent déterminés par le serveur.
- L’agrégation Actions reprend le filtre du module Actions. Le Président et la Secrétaire voient les actions du comité, le Membre voit celles qui lui sont attribuées, et les autres rôles suivent le périmètre du module. La priorité réelle des échéances conserve le libellé « Priorité haute » de la carte.
- Le dashboard et la cloche partagent les critères de la boîte personnelle et le masquage du contenu d’un avis dont la cible n’est plus accessible. Les titres et aperçus reprennent les traductions disponibles. Le dashboard se rafraîchit sur les mêmes événements que la cloche.
- Les cartes s’étirent jusqu’au bas de leur ligne, y compris si leur liste est vide. Les points de rupture, composants, libellés, couleurs et liens existants sont conservés.

## Vérifications exécutées

- `pnpm exec tsx --test backend/tests/dashboard.test.ts` a validé 21 scénarios sur une base PostgreSQL 18 isolée. Ils couvrent les droits des cinq rôles, les dates civiles, la cohérence des agrégats, la priorité des échéances et le masquage des avis dont la cible est inaccessible.
- Sur Chromium, la session Secrétaire a affiché les valeurs de l’API et un lien d’action réel. La session Administrateur a permis de mesurer l’alignement des trois paires de panneaux à 1 440 px avec des listes vides, puis leur empilement sans débordement à 820 et 390 px.
- `pnpm exec tsc --noEmit --incremental false` et `git diff --check` ont réussi.

## Checklist de vérification manuelle

Utiliser une base de test et les comptes du [jeu initial](../database/SEED.md). Ouvrir le tableau de bord sur `/fr/dashboards/analytics`.

| Compte ou contexte | Étapes | Résultat attendu |
| --- | --- | --- |
| Président `president@comite.test` et Secrétaire `secretaire@comite.test` | Comparer les indicateurs aux listes sources. Créer au moins quatre réunions planifiées à venir, dont deux le même jour à des heures différentes, et ajouter une réunion passée. | Le compteur inclut toutes les réunions planifiées accessibles à partir d’aujourd’hui à Alger. La liste affiche les trois premières, triées par date puis heure. Chaque ligne ouvre la réunion correspondante. |
| Membres `membre@comite.test`, `yanis@comite.test` et suppléante `sara@comite.test` | Prévoir des invitations différentes et distribuer des actions entre les membres. Comparer les trois sessions et ouvrir un lien de réunion et un lien d’action. | Chaque membre voit les réunions auxquelles il est rattaché et ses propres actions. Les décisions d’une réunion hors de son périmètre restent exclues des totaux. |
| Archiviste `archives@comite.test` | Comparer les décisions d’une réunion clôturée à celles d’une réunion planifiée sans invitation. Comparer les actions au module Actions. | Les décisions suivent la visibilité des réunions. La carte Actions ne révèle aucune affectation hors du périmètre du module Actions, y compris une action affectée au membre rattaché au compte Archiviste. |
| Administrateur `admin@comite.test` sans membre rattaché | Ouvrir le dashboard avec un annuaire actif et des activités existantes pour les autres comptes. | Réunions, actions et décisions restent à zéro. Le total des mandats actifs de l’annuaire et la boîte personnelle restent accessibles. |
| Président ou Secrétaire | Créer plus de quatre actions ouvertes, avec des échéances hier, aujourd’hui et plus tard. Définir une priorité haute et passer une des actions à Terminée. | Le graphique et les totaux intègrent le changement de statut. Les quatre premières échéances ouvertes s’affichent dans l’ordre serveur. Une action échue hier est signalée en retard. |
| Président et membre invité | Clore un scrutin sans quorum, puis comparer le dossier dans Décisions et le graphique du dashboard. Vérifier également une décision adoptée et une décision rejetée. | La décision sans quorum reste en attente. Les secteurs et compteurs reprennent les statuts métiers persistés. |
| Administrateur, puis un autre rôle | Consulter l’annuaire filtré par mandats en cours. Tester un mandat qui commence aujourd’hui, un qui se termine aujourd’hui et un terminé hier. | Les deux bornes sont inclusives à la date d’Alger pour le dashboard. Un membre avec plusieurs mandats actifs est compté une fois. |
| Compte destinataire d’une notification | Lire une notification puis l’archiver ou la retirer dans le centre. Revenir au dashboard et comparer avec la cloche. Tester un avis dont la cible n’est plus accessible. | Les compteurs correspondent, l’avis archivé ou retiré disparaît de l’activité récente et le contenu de la cible inaccessible est masqué. Les avis d’un autre compte restent absents. |
| Bureau, tablette et mobile | Comparer les bordures inférieures des cartes avec des listes de longueurs différentes, dont une liste vide. Vérifier la disposition en réduisant la largeur. | Chaque paire visible sur une même ligne s’aligne. Sous le point de rupture des panneaux, les cartes s’empilent dans l’ordre existant sans déborder. |
| Session expirée ou indisponibilité du service | Recharger après expiration de la session. Sur une session valide, simuler une indisponibilité de l’endpoint puis réessayer après rétablissement. | Le parcours de reconnexion s’applique si nécessaire. Les indicateurs indisponibles affichent un tiret, puis retrouvent leurs valeurs réelles après une réponse valide. |

## Limites

- Le backend fournit cinq avis récents. La carte « Activité récente » en affiche trois pour conserver le format validé. Le centre de notifications donne accès aux autres avis.
- Le contrat inclut les réunions encore planifiées le jour même, même si leur heure de début est passée. Le dashboard applique la date civile d’Alger aux mandats comme aux réunions et échéances. L’annuaire peut basculer sur la date UTC une heure plus tard.
- Les données sont actualisées à l’ouverture, au retour sur l’onglet et lors du rafraîchissement de la boîte personnelle, dont la vérification périodique toutes les 30 secondes lorsque l’onglet est visible.
