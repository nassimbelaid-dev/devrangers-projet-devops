# PRÉSENTATION DU MODULE BACKEND : MEETINGS (Réunions, Convocations & Présences)

---

## 1. OBJECTIF DU MODULE

Le module `meetings` gère l'intégralité du cycle de vie des réunions du Comité Scientifique : planification, composition des participants selon leurs mandats, envoi des convocations, déroulement de séance, feuille de présence, clôture et annulation.

Il repose sur trois modèles principaux dans Prisma :

- `Meeting` : la séance elle-même (titre, date civile, heure de début/fin, lieu, description, statut, horodatages d'envoi des convocations, de démarrage et de clôture).
- `MeetingParticipant` : l'inscription d'un membre à une réunion avec le mandat exact (`mandateId`) qui fonde sa participation à cette date, ainsi que son statut de présence (`attendance` : présent, absent ou non renseigné).
- `Notification` & `AuditEvent` : traçabilité complète dans le journal d'audit et notifications automatiques aux participants convoqués.

---

## 2. ARCHITECTURE DU CODE

Le module suit strictement l'architecture en couches du projet :

### a) Validation et Contrats (`backend/modules/meetings/meetings.dto.ts`)

- Schémas Zod stricts (`.strict()`) rejetant tout champ inconnu ou statut imposé par le client.
- Validation des dates civiles (`YYYY-MM-DD`) et des heures locales (`HH:mm`), avec vérification systématique que `startTime < endTime`.
- Validation de l'unicité des identifiants dans les listes (`memberIds` et `entries` de présence) pour éviter les doublons.
- DTO de sortie structurés (`MeetingSummaryDto`, `MeetingDetailDto`, `MeetingParticipantDto`, `MeetingAgendaItemDto`).

### b) Accès aux données & Visibilité (`backend/modules/meetings/meetings.repository.ts`)

- Périmètre de lecture centralisé (`buildVisibilityWhere`) appliqué à toutes les lectures (liste, calendrier et détail) :
  - `PRESIDENT` et `SECRETARY` : voient toutes les réunions.
  - `ARCHIVIST` : voit les réunions clôturées (`CLOSED`, `MINUTES_SIGNED`) ainsi que celles où il participe personnellement.
  - `MEMBER` et `ADMIN` : voient uniquement les réunions auxquelles leur membre lié participe (un `ADMIN` sans membre lié n'a aucun accès global).
- Gestion sécurisée du remplacement des participants (`replaceMeetingParticipants`) : si un participant est retiré ou change de mandat, ses éventuels votes dans un scrutin encore ouvert (`OPEN`) sont nettoyés proprement avant la mise à jour.

### c) Logique Métier & Transactions (`backend/modules/meetings/meetings.service.ts`)

- Toutes les écritures s'exécutent dans `runInCommitteeTransaction` (verrou consultatif PostgreSQL global + revalidation de l'acteur en base).
- Liaison automatique au mandat : lors de l'ajout de participants ou d'un changement de date, le service appelle `getApplicableMandateForDate` pour vérifier que chaque membre possède un mandat valide le jour de la séance (bornes inclusives). À défaut, l'opération est rejetée (`422 MANDATE_NOT_APPLICABLE`).
- Génération systématique d'événements d'audit (`MEETING_PLANNED`, `MEETING_UPDATED`, `MEETING_PARTICIPANTS_REPLACED`, `MEETING_INVITATIONS_SENT`, `MEETING_ATTENDANCE_UPDATED`, `MEETING_STARTED`, `MEETING_CLOSED`, `MEETING_CANCELLED`).

### d) Routes API REST (`src/app/api/v1/meetings/...`)

| Route                                    | Description                                                    |
| ---------------------------------------- | -------------------------------------------------------------- |
| `GET /api/v1/meetings`                   | liste paginée et vue calendrier (`from`, `to`, `status`, `q`). |
| `POST /api/v1/meetings`                  | planification d'une réunion (`SECRETARY`).                     |
| `GET /api/v1/meetings/[id]`              | détail complet (infos, participants, agenda).                  |
| `PATCH /api/v1/meetings/[id]`            | modification d'une réunion `PLANNED` (`SECRETARY`).            |
| `PUT /api/v1/meetings/[id]/participants` | remplacement de la liste des participants (`SECRETARY`).       |
| `POST /api/v1/meetings/[id]/invitations` | envoi ou renvoi des convocations (`SECRETARY`).                |
| `PATCH /api/v1/meetings/[id]/attendance` | saisie de la feuille de présence (`PRESIDENT` ou `SECRETARY`). |
| `POST /api/v1/meetings/[id]/start`       | démarrage de la séance (`PRESIDENT`).                          |
| `POST /api/v1/meetings/[id]/close`       | clôture de la séance (`PRESIDENT`).                            |
| `POST /api/v1/meetings/[id]/cancel`      | annulation d'une réunion `PLANNED` (`SECRETARY`).              |

---

## 3. CYCLE DE VIE ET RÈGLES MÉTIER CLÉS

### 1. Répartition des rôles (RBAC)

- `SECRETARY` (`meetings.manage`) : planifie, modifie, gère les participants, envoie les convocations et annule les réunions.
- `PRESIDENT` (`meetings.run`) : démarre et clôture la séance.
- `PRESIDENT` & `SECRETARY` (`attendance.manage`) : renseignent les présences pendant la séance.
- Une réunion hors périmètre de lecture renvoie `404 NOT_FOUND` (pas de fuite d'information sur son existence).

### 2. Convocations et Notifications intelligentes

- L'envoi de convocation (`POST .../invitations`) refuse (`409 NO_ACTIVE_INVITEES`) si aucun participant ne dispose d'un compte utilisateur actif.
- Le renvoi volontaire est autorisé et génère de nouvelles notifications.
- Si une réunion déjà convoquée subit une modification significative (date, horaire, salle ou liste des participants), une notification `REUNION_MODIFIEE` est envoyée à l'UNION des anciens et nouveaux participants actifs.
- Si une réunion est annulée après convocation, tous les comptes ayant été convoqués reçoivent une notification `REUNION_ANNULEE` (même s'ils avaient archivé ou supprimé la convocation initiale de leur boîte).

### 3. Verrous d'état et Intégrité des Scrutins

- `PLANNED` -> `IN_PROGRESS` (`start`) : exige des informations complètes, au moins 1 participant et au moins 1 point d'ordre du jour `APPROVED`.
- Une fois `IN_PROGRESS`, la planification et la liste des participants sont figées (`409 MEETING_STATE_CONFLICT`).
- Les présences (`attendance`) ne sont modifiables que lorsque la séance est `IN_PROGRESS` (figées avant démarrage et après clôture).
- `IN_PROGRESS` -> `CLOSED` (`close`) : refusé (`409 MEETING_OPEN_BALLOT`) tant qu'un scrutin (`Ballot`) lié à la réunion est encore ouvert (`OPEN`).
- `PLANNED` -> `CANCELLED` (`cancel`) : impossible une fois démarrée ou clôturée.

---

## 4. TESTS & VALIDATION QUALITÉ

- Suite de tests d'intégration (`backend/tests/meetings.test.ts`) exécutée sur base PostgreSQL vierge dédiée (`pnpm test:backend` — 110/110 tests passés) :
  - Contrôle d'accès RBAC et règles de visibilité (membre invité, non-invité, archiviste sur réunion clôturée, admin sans membre lié).
  - Résolution des mandats aux bornes inclusives et revalidation après déplacement de date (`422 MANDATE_NOT_APPLICABLE`).
  - Convocations sans destinataire actif (`409`), renvoi, union des destinataires après modification et notifications d'annulation.
  - Prérequis de démarrage, feuille de présence et blocage de clôture si un scrutin est ouvert.
  - Concurrence transactionnelle : exécution simultanée de `start`, `cancel` et `PATCH` garantissant un seul vainqueur et un état final cohérent en base.
- Collection Postman (`qa/postman/meetings.postman_collection.json`) prête à exécuter via le Collection Runner pour les tests fonctionnels.
