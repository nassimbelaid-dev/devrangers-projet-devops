# Intégration frontend-backend des procès-verbaux et des archives

## Modifications

- `src/lib/api/minutes.ts` et `src/lib/api/archives.ts` utilisent le client HTTP authentifié existant. Les onglets Documents, Procès-verbaux et Archives conservent leurs composants, leurs filtres et leur disposition. Le sélecteur de réunions, les cartes, l’éditeur, l’aperçu, l’impression et les archives utilisent les données PostgreSQL.
- L’éditeur enregistre le compte rendu et les suites à donner. Le parcours conserve la soumission au président, le retour au secrétaire, la signature et l’archivage. La demande de correction recueille la note obligatoire dans la boîte de dialogue du navigateur. Les erreurs du serveur sont affichées dans les composants de retour existants.
- Le détail d’un brouillon expose `draftPreview`. Dès la soumission, l’aperçu et l’impression reprennent uniquement `officialSnapshot` pour le contenu de séance. Les titres des PV soumis, signés et archivés affichés dans les listes proviennent aussi de la capture. Les captures historiques importées restent lisibles avec la précision effectivement conservée.
- Les archives regroupent les PV, les décisions et les documents visibles. Elles affichent la date, la réunion et le nom de l’archiviste lorsqu’ils sont renseignés. « Consulter » ouvre le détail métier correspondant. L’Archiviste retrouve les commandes d’archivage dans les détails des décisions et des documents éligibles.

## Endpoints exploités

Le préfixe commun est `/api/v1`. Les identifiants des entités sont les UUID persistés.

| Méthode et chemin | Usage |
| --- | --- |
| `GET /minutes` | Liste visible, filtres `status`, `meetingId`, `q`, `page`, `pageSize`. |
| `GET /minutes/{id}` | Détail, version et note de correction. Aperçu courant pour le brouillon ou capture officielle pour les autres états. |
| `POST /meetings/{id}/minutes` | Créer le brouillon unique de la réunion. |
| `PATCH /minutes/{id}` | Enregistrer `summary` et `nextSteps` dans un brouillon. |
| `POST /minutes/{id}/submit` | Figer la capture et soumettre la version à signer. |
| `POST /minutes/{id}/return` | Renvoyer au secrétaire avec `correctionNote`. |
| `POST /minutes/{id}/sign` | Signer avec `expectedVersion`. |
| `POST /minutes/{id}/archive` | Archiver le PV signé. |
| `GET /archives` | Agrégation avec `type`, `meetingId`, `from`, `to`, `q`, `page` et `pageSize`. |
| `POST /decisions/{id}/archive` | Archiver une décision définitive. |
| `POST /documents/{id}/archive` | Archiver un document approuvé éligible. |
| Services Réunions, Décisions, Documents et Fichiers existants | Sélecteur des réunions, recherche des décisions, détails des archives documentaires, historique et téléchargement sous contrôle d’accès. |

## Permissions, cycle de vie et intégrité

| Opération | Rôle et conditions |
| --- | --- |
| Lire un PV `DRAFT` ou `TO_SIGN` | Président et Secrétaire. |
| Lire un PV `SIGNED` ou `ARCHIVED` | Président et Secrétaire. Archiviste pour les réunions clôturées ou signées et celles auxquelles il est rattaché. Membre et Administrateur selon le périmètre de lecture des réunions. Un identifiant hors périmètre renvoie `404`. |
| Créer ou modifier | Secrétaire. Un seul PV pour une réunion `IN_PROGRESS` ou `CLOSED`. Modification textuelle réservée à `DRAFT`. |
| Soumettre | Secrétaire. Réunion `CLOSED`, résumé non blanc et au moins une présence enregistrée. État `TO_SIGN`, nouvelle version et capture de séance. |
| Valider ou retourner | Président. La validation finale est la signature de `TO_SIGN` à la version attendue. Un retour ramène le PV à `DRAFT` avec note obligatoire. Une nouvelle soumission recapture la séance. |
| Signer | Président. La transaction enregistre le signataire et la date, puis fait passer le PV à `SIGNED` et la réunion à `MINUTES_SIGNED`. Conflit `409` pour une version périmée ou une signature concurrente. |
| Archiver | Archiviste. Les éléments éligibles sont les PV `SIGNED`, les décisions `ADOPTED` ou `REJECTED` d’une réunion `CLOSED` ou `MINUTES_SIGNED` et les documents visibles `APPROVED` sans réunion en cours. La décision conserve son statut. |

Les contrôles backend et les capacités de la session restent déterminants. La règle d’archivage des documents suit le contrat backend pour les documents approuvés visibles et interdit l’archivage pendant la séance. Le périmètre de la source s’applique avant le filtrage, le calcul du total et la pagination. Le filtre « Procès-verbal » réunit les PV métier et les documents de catégorie `MINUTES`.

La protection PostgreSQL existante fige le contenu, la version et la preuve de signature. Elle autorise la transition d’archivage avec ses métadonnées. L’unicité par réunion et les relations existantes restent garanties en base. La protection de suppression des actions citées lit les deux formats de capture v1. Aucune migration n’est nécessaire.

## Interactions intermodules

| Module | Données et contrôles |
| --- | --- |
| Réunions et présences | Métadonnées de séance, invités, présences et rôles proviennent des relations PostgreSQL. La clôture et une présence effective conditionnent la soumission. Une modification ultérieure du titre source ne change ni le titre capturé ni le résultat de la recherche du PV signé. |
| Ordre du jour et propositions | Les points approuvés sont capturés dans leur ordre enregistré. Les propositions en attente ou rejetées restent hors du contenu officiel. |
| Décisions et scrutins | Le PV reprend les décisions rattachées et leurs résultats agrégés persistés quand ils existent. Les bulletins individuels restent hors de la capture. |
| Actions | La capture conserve les actions liées aux décisions, avec responsable, échéance et état disponibles à la soumission. Les mises à jour opérationnelles ultérieures restent visibles dans le module Actions. |
| Documents | Les archives et leurs liens ouvrent les ressources d’origine, avec leurs versions et permissions. La capture du PV n’embarque pas les pièces binaires. |
| Notifications | Soumission → `PV_SIGNATURE` au Président actif. Retour → `PV_CORRECTION` au Secrétaire actif. Signature → `PV_SIGNE` au Secrétaire actif et `PV_ARCHIVES` à l’Archiviste actif. L’écriture est transactionnelle et dédupliquée. Le lien interne ouvre le PV exact après contrôle de visibilité. |
| Journal d’audit | Les six transitions PV (`MINUTES_CREATED`, `MINUTES_UPDATED`, `MINUTES_SUBMITTED`, `MINUTES_RETURNED`, `MINUTES_SIGNED`, `MINUTES_ARCHIVED`) ainsi que `DOCUMENT_ARCHIVED` et `DECISION_ARCHIVED` utilisent le journal transactionnel existant. Les événements PV enregistrent les métadonnées de transition disponibles. Le texte du compte rendu et la note de correction restent dans le dossier métier. |

## Tests ciblés

| Commande | Résultat |
| --- | --- |
| `pnpm exec tsx --test backend/tests/minutes-archives.test.ts` | 12 scénarios réussis sur une base PostgreSQL 18 dédiée avec migrations et jeu initial. Rôles, unicité, présences, soumission et retour, notifications, conflit de version, signature concurrente, capture figée, verrou SQL, droits d’archivage et recherche unifiée. |
| `pnpm exec tsx --test qa/minutes-archives-api.test.ts qa/notifications-api.test.ts` | 6 tests réussis. Contrats HTTP, version attendue, restitution des deux formats de capture, échappement du contenu imprimé, identifiants d’action protégés et lien de notification. |
| `pnpm exec tsc --noEmit --incremental false` | Vérification des types réussie. |

## Checklist manuelle

Utiliser l’environnement de test et les comptes du [jeu initial](../database/SEED.md). Ouvrir des sessions distinctes pour comparer les droits et réceptionner les notifications.

| Rôles et comptes | Étapes | Résultat attendu |
| --- | --- | --- |
| Secrétaire `secretaire@comite.test`, Président `president@comite.test` | Planifier une réunion, inviter un membre titulaire, faire approuver un point d’ordre du jour, puis démarrer la séance. Dans Documents → Procès-verbaux, créer le brouillon. | La réunion planifiée n’est pas proposée avant son démarrage. Après création, la référence est persistée, la réunion disparaît des choix de création et l’aperçu affiche le point approuvé. |
| Secrétaire | Saisir un compte rendu et des notes, enregistrer puis recharger. Renseigner des présences dans Réunions, dont une absence et une présence. | Le texte est conservé. Les états de présence dans le brouillon proviennent de la réunion. La soumission reste indisponible tant que la séance est en cours. |
| Président, Secrétaire, membre éligible `membre@comite.test` | En séance, créer une décision et clore un scrutin selon les règles du quorum. Attribuer une action à partir de la décision selon les droits, puis clôturer la réunion. | Le brouillon reprend la décision, les totaux du scrutin et l’action. Les choix individuels restent confidentiels. Avec un résumé vide ou sans présence, le serveur refuse la soumission. |
| Secrétaire, Président | Enregistrer un résumé, soumettre et ouvrir l’avis `PV_SIGNATURE`. Du côté Président, demander une correction et renseigner une note, puis ouvrir l’avis côté Secrétaire et soumettre de nouveau. | Chaque notice arrive au destinataire prévu. La note est visible dans le brouillon. La nouvelle soumission incrémente la version et fournit une nouvelle capture. Le lien de chaque avis ouvre le PV concerné. |
| Président | Ouvrir le PV à signer dans deux fenêtres et signer presque simultanément. | Une seule signature aboutit. La seconde demande rencontre un conflit d’état ou de version. La réunion indique « PV signé » et les avis `PV_SIGNE` et `PV_ARCHIVES` sont produits une seule fois pour leurs destinataires. |
| Membre invité `membre@comite.test`, membre non invité `yanis@comite.test`, Administrateur `admin@comite.test` | Reprendre le lien direct du PV et tester en brouillon, à signer puis signé. Vérifier les commandes visibles dans chaque session. | Brouillon et PV à signer sont masqués à ces rôles. Seul le lecteur dans le périmètre de la réunion voit le PV signé. L’Administrateur ne dispose d’aucun droit d’écriture PV. |
| Responsable de l’action et lecteur autorisé | Modifier l’état de l’action dans son module après signature, rouvrir le PV et lancer « Imprimer / PDF ». | Le PV et son impression conservent le texte, les totaux et l’état de l’action capturés. L’action opérationnelle présente son état courant. |
| Archiviste `archives@comite.test` | Depuis les détails, archiver le PV signé, la décision définitive et un document approuvé visible. Dans Archives, filtrer par réunion, date, type et recherche sans accents. Consulter les trois lignes. | Métadonnées d’archivage persistées. Le PV archivé s’ouvre en lecture seule, la décision conserve son résultat et le document conserve ses versions. Une décision en attente et un document lié à une réunion en cours ne sont pas proposés à l’archivage. |
| Membre, Archiviste | Rechercher un document archivé de visibilité Présidence comme membre, puis comme Archiviste dans le périmètre de la réunion. | Le document et ses métadonnées sont absents de la session Membre. L’Archiviste autorisé peut le consulter sans modifier sa visibilité. |
| Administrateur | Dans Journal d’audit, filtrer sur le PV, la décision et le document utilisés. | Les mutations réussies sont présentes avec acteur et date. Aucune entrée de signature supplémentaire après le conflit. Aucune note de correction ni aucun compte rendu dans les détails d’audit PV. |

## Limites et écarts relevés

- La comparaison visuelle et le parcours complet dans le navigateur restent à vérifier avec la checklist. Les tests automatisés ciblent les API, la base et le rendu des données pour l’impression.
- La soumission suit le contrat existant. Lorsqu’une rédaction a changé, l’interface enregistre le brouillon puis soumet. Si la seconde requête échoue, le texte enregistré reste dans le brouillon.
- Les archives et la recherche des PV parcourent les projections autorisées avant la pagination. La recherche est dimensionnée pour le volume d’un comité. Les fichiers binaires restent consultables via Documents selon leurs permissions.
- Pour les imports historiques, seules les informations conservées sont affichées. Les données manquantes restent inconnues, notamment l’heure de signature et l’état exact de certaines actions.
- L’architecture laisse ouverte la règle applicable à une action supprimée entre la soumission et la signature. La signature conserve la capture soumise et la protection existante s’applique après signature.
