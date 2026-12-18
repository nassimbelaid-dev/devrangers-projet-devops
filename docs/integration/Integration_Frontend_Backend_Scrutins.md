# Intégration frontend-backend des votes, scrutins et résultats

## Restauration de l’interface validée

La page reprend la disposition du commit `bcb8ac9` avec les trois indicateurs, la grille de scrutins, le détail intégré à la page, le panneau de quorum, les onglets **Présences et votes** et **Résultats**, ainsi que les dialogues de création et de clôture. La création, les seuils et le vote utilisent toujours les commandes API existantes.

`GET /ballots` ajoute la date de réunion et un filtre `outcome` pour compter les scrutins adoptés sur toutes les pages. `GET /ballots/{id}` projette le quorum, le contexte de la réunion et les sièges et présences disponibles. Pour un scrutin clos, ces données viennent du résultat et des captures PostgreSQL, y compris celles du seed historique. La liste des sièges n’est pas reconstruite à partir des mandats courants si une capture est incomplète. Les graphiques des suffrages s’affichent après clôture. L’effacement collectif et la réouverture du prototype sont absents, conformément au contrat backend.

Vérification de la restauration avec `pnpm exec tsc --noEmit --incremental false` et huit contrôles ciblés réussis. Deux couvrent les contrats API, trois les nouvelles projections et trois le rendu HTML des graphiques et des commandes de vote. La comparaison visuelle en navigateur et la validation sur PostgreSQL restent à effectuer.

## État avant et après la vérification

L’intégration livrée avec Décisions couvrait déjà les sept opérations API. La page **Votes et résultats** lisait la liste paginée et le détail réels. Le composant `ConnectedBallot` servait aussi à ouvrir un scrutin, à modifier ses seuils, à déposer, modifier ou retirer son vote et à clôturer le scrutin depuis la fiche d’une décision. Les résultats et la représentation provenaient de l’API. Le calcul du prototype restait utilisé dans le module PV et son store de démonstration.

Depuis **Votes et résultats**, le rafraîchissement du bilan après une clôture entraînait aussi le rechargement de la sélection et démontait sa boîte de dialogue. Le détail ouvert n’avait pas de commande dédiée pour relire la représentation après une modification de présence. La sélection est désormais indépendante du rafraîchissement de la liste. Le détail reste ouvert pendant la relecture et affiche le résultat enregistré. **Actualiser le scrutin** rafraîchit la représentation, le vote propre et l’état de la décision sans recharger la page. **Gérer les présences** ouvre directement l’onglet **Participants** de la réunion pour le président ou le secrétaire pendant la séance. Cette feuille réelle demeure la source des présences. **Voir la décision** ouvre la fiche de la page Décisions et Actions, avec ses actions liées et ses commandes autorisées.

Les URL historiques connues dans la page Votes sont redirigées vers les UUID correspondants du seed. La page utilise ensuite les mêmes API et les mêmes filtres de visibilité que pour tout autre UUID. Un scrutin absent de PostgreSQL ou hors périmètre reste introuvable.

## Fichiers et périmètre

| Fichier | Modification |
|---|---|
| `src/features/votes/votes-client.tsx` | Révisions de la liste et de la sélection dissociées. Chaque fiche est liée à l’UUID du scrutin sélectionné. |
| `src/features/decisions/connected-ballot.tsx` | Relecture explicite d’un scrutin ouvert, lien vers les présences et verrou de soumission immédiat. Les mutations réussies relisent la décision ou le scrutin selon l’opération. |
| `src/features/decisions/decision-details.tsx` | Lien de la fiche ouverte depuis Votes vers la fiche Décisions et Actions. |
| `src/features/meetings/meetings-client.tsx` et `meeting-details.tsx` | Lien profond vers l’onglet Participants, avec nettoyage du paramètre lors de la fermeture ou d’une autre sélection. |
| `src/features/ui-text.ts` | Libellé d’actualisation en anglais et en arabe. |
| `docs/integration/Integration_Frontend_Backend_Scrutins.md` | Recette, règles contrôlées et résultats de vérification. |

Le client `src/lib/api/ballots.ts` réutilise `apiRequest` et `apiPageRequest`, les DTO backend et la session existante. Les règles et calculs demeurent dans les services et la base. Cette intervention a porté sur le frontend et sa documentation, sans évolution du schéma ou des migrations.

## Endpoints exploités

Les chemins sont relatifs à `/api/v1`.

| Méthode et chemin | Usage et contrat |
|---|---|
| `GET /ballots` | Recherche `q` par référence ou titre, filtre `state`, pagination `page` et `pageSize`. L’API accepte aussi `meetingId`. Renvoie les scrutins visibles et `page.total`. |
| `GET /ballots/{id}` | Seuils, état, représentation, `canVote`, vote propre et résultat définitif nullable. |
| `POST /decisions/{id}/ballot` | Seuils décimaux facultatifs au contrat. L’interface propose 60 % et 50 %. Retour 201. |
| `PATCH /ballots/{id}/thresholds` | Enregistre au moins un seuil pendant `OPEN`. Retour 200. |
| `PUT /ballots/{id}/my-vote` | `{ "choice": "FOR" }`, `AGAINST` ou `ABSTAIN`. Retour 200 avec le vote propre. |
| `DELETE /ballots/{id}/my-vote` | Retrait du vote propre. Retour 204. |
| `POST /ballots/{id}/close` | Clôture et retour du détail avec le résultat enregistré. Retour 200. |
| `GET /decisions/{id}` | État de la décision et de la séance, lien du scrutin, provenance de la décision et éventuel blocage sans quorum. |

L’interface affiche les erreurs avec `ApiFeedback`. Une entrée mal formée produit un 400. Une session manquante ou révoquée produit un 401. Une capacité absente ou un vote inéligible sur un scrutin visible produit un 403. Un scrutin hors périmètre produit un 404 à la lecture. Les états incompatibles produisent un 409, notamment `BALLOT_ALREADY_CLOSED`, `BALLOT_ALREADY_EXISTS` et `BALLOT_MEETING_STATE_CONFLICT`.

## Permissions et règles vérifiées dans le code

| Rôle | Scrutins et résultats visibles | Ouvrir, régler et clôturer | Déposer, changer ou retirer son vote | Gérer les présences |
|---|---|---|---|---|
| Président | Réunions accessibles au rôle | Pendant la séance. Ouverture sur décision `PENDING` sans scrutin. Modification et clôture sur scrutin `OPEN`. | Oui, si membre lié et représentant éligible | Pendant la séance |
| Secrétaire | Réunions accessibles au rôle | — | Oui, si membre lié et représentant éligible | Pendant la séance |
| Membre titulaire | Réunions auxquelles le membre participe | — | Oui, si titulaire présent et mandat valide | — |
| Membre suppléant | Réunions auxquelles le membre participe | — | Oui, si présent avec mandat valide et représentant effectif du siège | — |
| Archiviste | Réunions clôturées ou avec PV signé, ainsi que ses réunions comme participant si le compte est lié | — | — | — |
| Administrateur | Réunions auxquelles son membre lié participe, si applicable | — | — | — |

La politique de lecture est partagée avec Réunions et Décisions. Le serveur déduit l’identité de la session, contrôle les capacités et revalide l’acteur dans la transaction. Un compte dépourvu de membre lié ne peut pas voter. Le titulaire présent prime. Le suppléant présent ne représente le siège que si le titulaire est absent ou si le siège est vacant. Une présence inconnue ne rend pas le participant éligible. Les votes invalidés par une modification de présence sont retirés de tous les scrutins ouverts de la séance, sans rétablissement automatique. Un mandat référencé par une participation ou un vote est protégé contre les modifications par le service Comité.

Chaque décision a au plus un scrutin. Les uniques `(ballotId, seatId)` et `(ballotId, participationId)` ainsi que les clés étrangères composites garantissent la cohérence avec le siège, la participation, le mandat et la réunion. Le serveur ne projette aucun choix d’autrui, y compris pour le président et l’administrateur. Les représentants affichés sont dissociés des choix. Le scrutin ouvert ne publie pas d’agrégats provisoires de vote.

Le quorum compare les sièges représentés à `ceil(sièges actifs × seuil / 100)`. Les suffrages exprimés sont **Pour + Contre**. Avec quorum, le pourcentage de **Pour** doit être strictement supérieur au seuil de majorité. Une égalité ou zéro suffrage exprimé entraîne un rejet. Sans quorum, le résultat est `QUORUM_NOT_REACHED`, la décision reste `PENDING` et aucun second scrutin ni action rattachée n’est autorisé pour cette décision.

La clôture écrit le résultat et les captures de présence et de représentation dans la même transaction que la décision, l’audit et, pour une décision définitive, les avis `AVIS_DECISION`. Les triggers interdisent de modifier un scrutin clos, ses votes et son résultat. Les contraintes différées imposent un résultat unique à l’état `CLOSED` et son absence à l’état `OPEN`. Une séance avec un scrutin ouvert ne peut pas être clôturée. Les règles SQL et transactionnelles ont été relues dans le dépôt. Leur exécution sur une base dédiée reste à valider.

Références [livrable Scrutins](../backend/SCRUTINS_BACKEND.md), [spécification Scrutins](../backend/sprint02/SPEC_BACKEND_SCRUTINS.md), [matrice des permissions](../ROLES_ET_PERMISSIONS.md), [règles d’intégrité](../database/REGLES_INTEGRITE.md) et [protections SQL](../database/PROTECTIONS_SQL.md).

## Vérifications réalisées

| Vérification | Commande ou méthode | Résultat |
|---|---|---|
| Contrats HTTP Décisions et Scrutins | `node --import tsx qa/decisions-api.test.ts` | 2 réussis, 0 échec. Contrats des sept opérations, session, pagination et propagation d’erreur. |
| Règles de calcul et validation | Script Node par entrée standard, important les fonctions réelles `computeBallotOutcome`, `thresholdPercentSchema` et `castVoteSchema` avec la transpilation TypeScript en mémoire | 4 réussis, 0 échec. Arrondi du quorum, majorité stricte avec abstention, zéro siège ou suffrage, seuils décimaux et rejet d’un siège fourni dans le vote. Le premier lancement par `tsx` sur l’entrée standard a été bloqué par `spawn EPERM`, puis les quatre vérifications ont été exécutées avec le compilateur TypeScript en mémoire. |
| TypeScript ciblé | Programme TypeScript construit avec `tsconfig.json`, diagnostics syntaxiques et sémantiques sur les six fichiers frontend modifiés | 6 fichiers vérifiés, zéro diagnostic. |
| Diff | `git diff --check` | Réussi. |
| Documentation | Contrôle des liens relatifs et des identifiants de recette avec Node | 7 liens locaux valides et 15 scénarios uniques. |
| Suite d’intégration réelle `backend/tests/ballots.test.ts` | Contrôle préalable de `TEST_DATABASE_URL` et de Docker | Suite non lancée. L’URL de test dédiée est absente et l’accès à Docker Desktop est refusé dans la session de travail. |
| Navigation réelle | Checklist ci-dessous | À valider sur une instance de recette. |

Les suites complètes, le build et ESLint sont hors périmètre de cette validation. Pour préparer une base de test sans utiliser la base de développement, suivre le [guide PostgreSQL](../database/TESTS_BDD.md). Le fichier de tests backend des scrutins couvre notamment les vérifications transactionnelles et la confidentialité sur PostgreSQL.

## Checklist manuelle depuis le navigateur

Utiliser une instance de recette et des sessions séparées. Les comptes du seed sont listés dans [SEED.md](../database/SEED.md). Préparer avec le **secrétaire** une réunion `QA Scrutins`, le **15/02/2027** de **09:00 à 11:00** en **Salle QA**, avec le président, le secrétaire, Nadia Bouzid et Sara Bensaïd. Laisser Yanis hors de cette réunion. Ajouter un point d’ordre du jour, le faire valider par le **président** puis démarrer la séance. Depuis sa fiche, le président crée cinq décisions en attente nommées `QA Adoption`, `QA Égalité`, `QA Sans quorum`, `QA Présence A` et `QA Présence B`. Ne pas clôturer la séance avant les tests ouverts et conserver les résultats sur la base dédiée.

- [ ] **SCR-01 — Liste réelle et liens historiques.** Président. Ouvrir **Votes et résultats**. Chercher un titre ou une référence existante, filtrer **Ouvert** puis **Clôturé**, puis essayer `aucun-resultat-qa`. Vérifier les résultats, l’état vide et la pagination s’il y a plus de 25 scrutins. Ouvrir un lien historique de scrutin du seed. La page doit le résoudre vers son UUID et afficher le résultat en base.
- [ ] **SCR-02 — Ouverture par le président.** Ouvrir `QA Adoption` dans **Décisions et suivi des actions**. Vérifier les valeurs proposées `60` et `50`, ouvrir le scrutin et suivre **Voir dans Votes et résultats**. La fiche montre `OPEN` et les seuils saisis. Après actualisation du navigateur, elle conserve le même UUID. Aucun bouton de deuxième ouverture n’est présent.
- [ ] **SCR-03 — Seuils et refus.** Président, `QA Adoption` ouvert. Essayer la majorité `101`, puis `50,50`. La première saisie est refusée avec une erreur sans modifier les seuils. La seconde est enregistrée. Vérifier aussi `60.001`, qui doit être refusé. Le secrétaire voit les seuils existants et n’a aucune commande pour les modifier.
- [ ] **SCR-04 — Accès par rôle.** Ouvrir la même URL avec président, secrétaire, Nadia et Sara invités. Ils peuvent consulter le scrutin, selon leur périmètre. Yanis non invité et l’administrateur du seed sans membre lié ne le voient pas dans la liste et obtiennent un 404 sur le lien direct. L’archiviste non invité ne le voit qu’après clôture de la réunion. Aucun de ces comptes lecture seule ne dispose d’une commande de gestion ou de vote.
- [ ] **SCR-05 — Vote propre et remplacement.** Secrétaire. Dans le scrutin ouvert, cliquer **Gérer les présences**. La réunion s’ouvre sur **Participants**. Marquer Nadia et Sara présentes. Ouvrir le scrutin avec Nadia, choisir **Pour**, passer à **Contre**, puis **Retirer mon vote**. Le choix est remplacé dans le même siège, puis disparaît. Avec Sara, vérifier que Nadia représente le siège et que Sara ne peut pas voter tant que Nadia est présente.
- [ ] **SCR-06 — Invalidation et relecture.** Président, ouvrir `QA Présence A` et `QA Présence B`. Avec Nadia présente, voter dans les deux. Avec le secrétaire, marquer Nadia absente dans la réunion. Dans les deux scrutins, cliquer **Actualiser le scrutin**. Nadia perd son vote et les commandes, Sara représente le siège. Remettre Nadia présente pour contrôler que ses choix précédents ne reviennent pas. Refaire avec une présence non renseignée et vérifier l’absence d’éligibilité.
- [ ] **SCR-07 — Président et secrétaire votants.** Marquer les deux présents et vérifier leurs mandats et sièges de recette. Ils peuvent voter pour leur siège s’ils le représentent. Marquer le secrétaire absent puis actualiser. Ses commandes disparaissent. Le président peut toujours gérer le scrutin, indépendamment de son propre droit de vote.
- [ ] **SCR-08 — Confidentialité et agrégats.** Avec les outils Réseau, comparer `GET /api/v1/ballots/{id}` sous Nadia, Sara et président. Vérifier que `myVote` correspond uniquement au compte courant et qu’aucun choix nominatif d’autrui n’est transmis. Avant clôture, `result` est nul. Vérifier que le détail clos n’expose que les agrégats et la représentation figée.
- [ ] **SCR-09 — Adoption et actions.** Président. Pour `QA Adoption`, fixer le quorum à `1`, la majorité à `50`, garder au moins un siège représenté et déposer un seul **Pour**. Ouvrir le scrutin depuis Votes puis cliquer **Clôturer le scrutin** et confirmer. La fiche reste ouverte, indique **Adoptée** et affiche le résultat. La liste se rafraîchit. Suivre **Voir la décision** et vérifier que le président ou le secrétaire peut ajouter une action pré-rattachée. L’avis définitif est visible pour les participants ayant un compte actif.
- [ ] **SCR-10 — Égalité et abstention.** Président. Ouvrir `QA Égalité` avec quorum `1` et majorité `50`. Faire voter **Pour** et **Contre** à deux sièges distincts, et **Abstention** à un troisième siège représenté. Clôturer. La décision est rejetée, avec trois votes déposés et deux suffrages exprimés. Une nouvelle action ne peut pas être rattachée à cette décision.
- [ ] **SCR-11 — Quorum non atteint.** Président. Sur `QA Sans quorum`, ne garder qu’un siège représenté parmi plusieurs sièges actifs. Fixer le quorum à `100`, puis clôturer. Le résultat indique **Quorum non atteint** et la décision reste en attente. Aucune réouverture, second scrutin ou action liée n’est proposée. Un POST d’ouverture direct sur cet UUID est refusé avec 409.
- [ ] **SCR-12 — Intégrité après clôture.** Relever les agrégats, seuils et représentants de `QA Adoption`. Modifier la présence d’un participant sur la réunion encore en cours, puis rouvrir le scrutin dans un autre navigateur autorisé. Les valeurs précédentes sont identiques. Pour un président et un membre autorisés sur le plan du rôle, vérifier respectivement le refus 409 d’une modification de seuil ou d’un vote sur le scrutin clos.
- [ ] **SCR-13 — État de la réunion.** Président. Avec `QA Présence A` encore ouvert, essayer de clore la réunion. La clôture reste bloquée. Terminer les scrutins restants puis fermer la réunion. Reconnecter l’archiviste et vérifier la lecture du résultat persistant. Aucun compte ne peut ouvrir de scrutin sur la séance clôturée.
- [ ] **SCR-14 — Deux navigateurs et conflit.** Sur un scrutin distinct de recette, essayer de déposer un vote au moment où le président clôture depuis un autre navigateur. Le vote accepté appartient au résultat ou le serveur refuse le dépôt arrivé après clôture. Recharger les deux fenêtres et comparer le résultat. Une double soumission rapide dans la même fenêtre ne doit pas déclencher deux demandes simultanées.
- [ ] **SCR-15 — Session, erreurs et langues.** Sur une instance de recette, expirer la session et vérifier que le lecteur ne peut plus lire ou voter. Simuler une erreur réseau sur la liste ou le détail, puis rétablir la connexion et utiliser **Réessayer**. En français, anglais et arabe sur écran étroit, vérifier le lien vers la feuille, le libellé d’actualisation, le détail et le résultat.

## Limites restantes

- L’actualisation entre navigateurs est à la demande. Il n’existe pas de canal de diffusion en direct pour les changements de présence, de seuil ou de vote.
- Le module PV frontend lit encore ses données de démonstration. Les résultats réels affichés dans Votes et Décisions ne sont pas importés dans ce prototype et aucune correspondance fictive n’a été ajoutée. La préparation et la signature d’un PV réel restent à valider lors de l’intégration de ce module.
- La vérification réelle des transactions, des protections SQL et de la persistance PostgreSQL dépend de la base de test et de la recette navigateur.
