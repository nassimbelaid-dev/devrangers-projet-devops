"use client"

// Locale maps intentionally share a source phrase where features reuse the same label.
import { useParams } from "next/navigation"

const translations: Record<string, Record<string, string>> = {
  en: {
    "Espace du comité": "Committee workspace",
    "Connectez-vous avec votre compte du comité.":
      "Sign in with your committee account.",
    "Session sécurisée": "Secure session",
    "Trop de tentatives. Réessayez plus tard.":
      "Too many attempts. Try again later.",
    "Vérifiez le format et la longueur des champs.":
      "Check the format and length of the fields.",
    "Cette adresse n’est pas autorisée pour la connexion.":
      "Sign-in is unavailable from this application address.",
    "Connexion indisponible. Réessayez dans un instant.":
      "Sign-in is unavailable. Try again shortly.",
    "Votre session a pris fin. Reconnectez-vous.":
      "Your session ended. Sign in again.",
    "Connexion en cours…": "Signing in…",
    "Vérification de la session…": "Checking your session…",
    "Session indisponible": "Session unavailable",
    "La vérification de la session a échoué. Réessayez dans un instant.":
      "Your session could not be checked. Try again shortly.",
    Réessayer: "Try again",
    "Déconnexion indisponible. Réessayez dans un instant.":
      "Sign-out is unavailable. Try again shortly.",
    "Déconnexion en cours…": "Signing out…",
    "Membre associé": "Linked member",
    "Consultez votre identité et gérez vos informations complémentaires.":
      "View your account details and manage additional information.",
    "Les informations complémentaires sont enregistrées dans ce navigateur.":
      "Additional information is saved in this browser.",
    "Président du comité": "Committee president",
    "Responsable des archives": "Archivist",
    "Membre du comité": "Committee member",
    "Membre suppléante": "Alternate committee member",
    "Accès non autorisé": "Access denied",
    "Votre rôle ne permet pas de consulter cette page.":
      "Your role does not allow you to view this page.",
    "Retour au tableau de bord": "Back to dashboard",
    Convocations: "Meeting invitations",
    "Non envoyées": "Not sent",
    "Envoyées le {date}": "Sent on {date}",
    "Envoyer les convocations": "Send invitations",
    "Renvoyer les convocations": "Resend invitations",
    "Confirmer l'envoi des convocations à tous les participants ?":
      "Send invitations to all participants?",
    "Les convocations ont été envoyées aux participants disposant d'un compte.":
      "Invitations were sent to participants with demo accounts.",
    "Envoyer un rappel": "Send a reminder",
    "Envoyer un rappel aux participants disposant d’un compte actif ?":
      "Send a reminder to participants with an active account?",
    "Le rappel a été envoyé aux participants disposant d’un compte actif.":
      "The reminder was sent to participants with an active account.",
    "Envoyer un rappel à {name} ?": "Send a reminder to {name}?",
    "Le rappel a été envoyé au responsable de l’action.":
      "The reminder was sent to the action’s assignee.",
    Absents: "Absent",
    "Non renseignés": "Not recorded",
    "Marquer tous présents": "Mark everyone present",
    "Remplace le titulaire absent": "Replaces the absent full member",
    "Procès-verbal à signer": "Minutes awaiting signature",
    "Correction du procès-verbal": "Minutes correction requested",
    "Procès-verbal signé": "Minutes signed",
    "Procès-verbal à archiver": "Minutes ready for archiving",
    "Procès-verbal en attente de signature": "Minutes awaiting signature",
    "Correction du procès-verbal demandée": "Minutes correction requested",
    "Procès-verbal disponible pour archivage": "Minutes ready for archiving",
    "Progression du workflow": "Workflow progress",
    "Démarrer la réunion": "Start meeting",
    "Clôturer la réunion": "Close meeting",
    "Rédiger le procès-verbal": "Draft minutes",
    "Ouvrir le procès-verbal": "Open minutes",
    "Consulter le procès-verbal signé": "View signed minutes",
    "Confirmer le démarrage de cette réunion ?": "Start this meeting?",
    "Confirmer la clôture de cette réunion ?": "Close this meeting?",
    "La réunion a démarré.": "The meeting has started.",
    "La réunion est clôturée.": "The meeting is closed.",
    "Clôturez tous les scrutins associés avant de clôturer la réunion.":
      "Close all associated ballots before closing the meeting.",
    "La clôture est bloquée : {count} scrutin(s) sont encore ouverts.":
      "Closure is blocked: {count} ballot(s) are still open.",
    "Points non traités : ils seront signalés dans le compte rendu sans bloquer la clôture.":
      "Uncovered agenda items will be identified in the minutes; they do not block closure.",
    "Statut géré par le workflow de la réunion.":
      "Meeting status is controlled by its workflow.",
    "Confirmer la signature simulée du PV ?":
      "Confirm simulated signing of the minutes?",
    "Retourner ce PV au secrétaire pour correction ?":
      "Return these minutes to the secretary for correction?",
    "Demander une correction": "Request corrections",
    "Le PV a été retourné au secrétaire pour correction.":
      "The minutes were returned to the secretary for corrections.",
    "Seul le secrétaire peut créer le PV pendant ou après une réunion démarrée.":
      "Only the secretary can create minutes during or after a meeting has started.",
    "Un PV existe déjà pour cette réunion.":
      "Minutes already exist for this meeting.",
    "Un PV peut être créé pendant ou après la réunion.":
      "Minutes can be created during or after the meeting.",
    "Le statut du PV doit évoluer par une action métier dédiée.":
      "Minutes status must change through a dedicated workflow action.",
    "Le statut d'une réunion ne peut être modifié que par une action du workflow.":
      "Meeting status can only change through a workflow action.",
    "Centre de notifications": "Notification center",
    "Retrouvez les convocations, rappels, échéances des actions et avis de décisions du comité.":
      "Find the committee's meeting notices, reminders, action deadlines, and decision notices.",
    "Résumé des notifications": "Notification summary",
    "Réinitialiser les notifications": "Reset notifications",
    "État des notifications": "Notification status",
    "Rechercher une notification": "Search notifications",
    "{count} notification affichée": "{count} notification shown",
    "{count} notifications affichées": "{count} notifications shown",
    "Réinitialiser les filtres": "Reset filters",
    "À surveiller": "Needs attention",
    "Non lue": "Unread",
    "Restaurer la notification": "Restore notification",
    "Archiver la notification": "Archive notification",
    Restaurer: "Restore",
    Archiver: "Archive",
    "{action} : {title}": "{action}: {title}",
    "Les exemples sont indépendants des autres modules. Les changements de réunions, d'actions et de décisions ne déclenchent pas automatiquement de notifications dans cette maquette.":
      "These examples are independent of other modules. Changes to meetings, actions, and decisions do not automatically trigger notifications in this demo.",
    "Ajoutez un exemple local à la boîte de réception, sans envoi réel.":
      "Add a local example to the inbox; nothing will actually be sent.",
    "Type d'événement": "Event type",
    "Rappel de réunion": "Meeting reminder",
    "Échéance d'action": "Action deadline",
    "Avis de décision": "Decision notice",
    "Cet exemple sera marqué « non lu » et disparaîtra à la prochaine actualisation de la page.":
      "This example will be marked as unread and disappear the next time the page is refreshed.",
    "Ajouter l'exemple": "Add example",
    "Notification fictive": "Demo notification",
    "Élément associé": "Related item",
    "Marquer non lue": "Mark as unread",
    "Marquer comme lue": "Mark as read",
    "Voir le module lié": "View related module",
    "Retrouvez les événements importants du comité au même endroit.":
      "Find the committee's important events in one place.",
    "Simuler une notification": "Simulate a notification",
    Actives: "Active",
    "Non lues": "Unread",
    Archivées: "Archived",
    "Boîte de réception": "Inbox",
    "Consultez et classez les dernières notifications.":
      "Review and organize recent notifications.",
    "Tout marquer lu": "Mark all as read",
    Réinitialiser: "Reset",
    "Toutes les catégories": "All categories",
    "Rechercher une notification...": "Search notifications...",
    "Aucune notification à afficher": "No notifications to display",
    "Modifiez les filtres, consultez un autre onglet ou simulez un nouvel événement.":
      "Change the filters, view another tab, or simulate a new event.",
    "Créer une notification": "Create a notification",
    "Gestion des réunions": "Meeting management",
    "Consultez les réunions, leurs participants et leurs ordres du jour.":
      "View meetings, their participants and their agendas.",
    "Planifiez les réunions du comité, sélectionnez les participants et préparez les ordres du jour.":
      "Schedule committee meetings, select participants, and prepare agendas.",
    "Nouvelle réunion": "New meeting",
    "Total réunions": "Total meetings",
    Planifiée: "Scheduled",
    Planifiées: "Scheduled",
    Terminée: "Completed",
    Annulée: "Cancelled",
    Toutes: "All",
    Liste: "List",
    Calendrier: "Calendar",
    "Rechercher une réunion...": "Search meetings...",
    "Filtrer par statut": "Filter by status",
    Réunion: "Meeting",
    "Date et heure": "Date and time",
    Salle: "Room",
    Participants: "Participants",
    Statut: "Status",
    Actions: "Actions",
    "Aucune réunion ne correspond aux filtres.":
      "No meetings match these filters.",
    Détails: "Details",
    Modifier: "Edit",
    "{count} réunion(s) affichée(s) sur {total}.":
      "{count} meeting(s) shown out of {total}.",
    "Créer une réunion": "Create a meeting",
    "Modifier la réunion": "Edit meeting",
    "Informations, participants et ordre du jour.":
      "Meeting information, participants, and agenda.",
    Informations: "Information",
    "Ordre du jour": "Agenda",
    "Titre *": "Title *",
    "Ex. Réunion ordinaire du comité": "e.g. Regular committee meeting",
    "Date *": "Date *",
    "Début *": "Start *",
    "Fin *": "End *",
    "Salle / lieu *": "Room / location *",
    "Ex. Salle B12": "e.g. Room B12",
    Description: "Description",
    "Objectifs et contexte de la réunion": "Meeting objectives and context",
    "Sélectionne les membres invités à cette réunion.":
      "Select the members invited to this meeting.",
    "Ajoute les points à discuter, choisis leur auteur et leur état de validation.":
      "Add agenda items, choose their author, and set their review status.",
    "Nouveau point à l'ordre du jour": "New agenda item",
    "Ex. Présentation des dossiers pédagogiques":
      "e.g. Presentation of teaching files",
    "Ajouter le point": "Add item",
    "Aucun point ajouté.": "No items added.",
    "Point {number}": "Item {number}",
    "Proposé par {name}": "Proposed by {name}",
    Monter: "Move up",
    Descendre: "Move down",
    Supprimer: "Delete",
    Membre: "Member",
    Annuler: "Cancel",
    "Enregistrer les modifications": "Save changes",
    "Créer la réunion": "Create meeting",
    "Renseigne le titre, la date, les horaires et la salle.":
      "Enter a title, date, time, and room.",
    "L'heure de fin doit être postérieure à l'heure de début.":
      "The end time must be after the start time.",
    "Les points de l'ordre du jour ne peuvent pas être vides.":
      "Agenda items cannot be empty.",
    "Informations et participants de la réunion.":
      "Meeting information and participants.",
    "{count} membre(s) invité(s)": "{count} invited member(s)",
    "Aucune description renseignée.": "No description provided.",
    "Aucun participant sélectionné.": "No participants selected.",
    "Aucun point à l'ordre du jour.": "No agenda items.",
    Fermer: "Close",
    "À examiner": "To review",
    "Ordre du jour validé": "Approved agenda",
    "Tous les points": "All items",
    Rejeté: "Rejected",
    Validé: "Approved",
    Proposé: "Proposed",
    "Comité scientifique": "Scientific committee",
    "Ordres du jour": "Agendas",
    "Proposez des sujets, examinez les demandes et organisez les points retenus pour chaque réunion.":
      "Propose topics, review requests, and organize approved items for each meeting.",
    "Proposer un point": "Propose an item",
    "Profil actif": "Active profile",
    "Cette réunion est {status}. Son ordre du jour est consultable, mais sa modification est désactivée dans son état actuel.":
      "This meeting is {status}. Its agenda can be viewed, but cannot be edited in its current state.",
    Validés: "Approved",
    Rejetés: "Rejected",
    "Points de la réunion": "Meeting items",
    "Examinez les propositions et consultez l'ordre du jour officiel.":
      "Review proposals and view the official agenda.",
    "Rechercher un point": "Search agenda items",
    "Rechercher un point…": "Search agenda items…",
    "Afficher les points": "Show agenda items",
    "Aucun point à afficher": "No items to display",
    "Essayez une autre recherche.": "Try another search.",
    "Les propositions à examiner apparaîtront ici.":
      "Proposals awaiting review will appear here.",
    "Le président n'a pas encore validé de point.":
      "The chair has not approved any items yet.",
    "Aucun point pour cette réunion.": "No items for this meeting.",
    "Monter ce point": "Move this item up",
    "Descendre ce point": "Move this item down",
    Voir: "View",
    Rejeter: "Reject",
    Valider: "Approve",
    Réexaminer: "Review again",
    Resoumettre: "Resubmit",
    "{count} point(s) affiché(s) sur {total} pour cette réunion.":
      "{count} item(s) shown out of {total} for this meeting.",
    "Aperçu de l'ordre du jour validé": "Approved agenda preview",
    "Aucun point validé pour cette réunion.":
      "No approved items for this meeting.",
    "Les points sont classés à l'aide des flèches (profil Président). Cet ordre est repris dans la fiche de la réunion.":
      "Use the arrows to order items (Chair profile). This order is reflected in the meeting details.",
    "Rejeter la proposition": "Reject proposal",
    "Motif du rejet *": "Reason for rejection *",
    "Précisez pourquoi ce sujet n'est pas retenu…":
      "Explain why this topic was not selected…",
    "Confirmer le rejet": "Confirm rejection",
    "Indiquez un motif pour expliquer le rejet au membre.":
      "Provide a reason for rejecting the proposal to the member.",
    "Modifier ma proposition": "Edit my proposal",
    "La proposition est soumise à validation du président (simulation frontend).":
      "The proposal is subject to chair approval (front-end simulation).",
    "Proposé par": "Proposed by",
    "Intitulé du point *": "Item title *",
    "Ex. Examen des propositions de sujets de PFE":
      "e.g. Review of proposed final-year project topics",
    "Description / justification": "Description / rationale",
    "Contexte, objectifs et éléments à examiner pendant la réunion…":
      "Context, objectives, and items to review during the meeting…",
    "Pièces jointes (facultatives)": "Attachments (optional)",
    "Jusqu'à 5 fichiers PDF, Word, image ou TXT, 10 Mo chacun. Fichiers conservés seulement dans ce navigateur.":
      "Up to 5 PDF, Word, image, or TXT files, 10 MB each. Files are stored only in this browser.",
    "Retirer cette pièce jointe": "Remove this attachment",
    "Retirer {name}": "Remove {name}",
    "Soumettre la proposition": "Submit proposal",
    "Le titre du point est obligatoire.": "The item title is required.",
    "Le titre ne peut pas dépasser 150 caractères.":
      "The title cannot exceed 150 characters.",
    Auteur: "Author",
    "Proposé le": "Proposed on",
    Position: "Position",
    "Point n° {number}": "Item no. {number}",
    "Examiné par": "Reviewed by",
    "Motif du rejet": "Reason for rejection",
    "Pièces jointes": "Attachments",
    "Aucune pièce jointe.": "No attachments.",
    Télécharger: "Download",
    "Exemple fictif": "Sample item",
    "Limite de {count} pièces jointes par proposition.":
      "Maximum {count} attachments per proposal.",
    "Fichier refusé : {name}. Formats autorisés : PDF, DOC, DOCX, PNG, JPG, TXT ; 10 Mo maximum.":
      "File rejected: {name}. Allowed formats: PDF, DOC, DOCX, PNG, JPG, TXT; 10 MB maximum.",
    "Membres et mandats": "Members and mandates",
    "Gérez l'annuaire, les fonctions, les périodes de mandat et les suppléants du comité scientifique.":
      "Manage the scientific committee directory, roles, mandate periods, and substitutes.",
    "Ajouter un membre": "Add member",
    "Total des membres": "Total members",
    "Mandats en cours": "Current mandates",
    "Suppléants actifs": "Active substitutes",
    "Mandats à échéance (90 j)": "Mandates expiring (90 days)",
    "Annuaire des membres": "Member directory",
    "Sièges et suppléances": "Seats and substitutes",
    "Annuaire du comité": "Committee directory",
    "{count} membre(s) affiché(s)": "{count} member(s) shown",
    "Rechercher un membre": "Search members",
    "Nom, e-mail, fonction...": "Name, email, role...",
    "Filtrer par rôle": "Filter by role",
    "Tous les rôles": "All roles",
    "Filtrer par mandat": "Filter by mandate",
    "Tous les mandats": "All mandates",
    Fonction: "Role",
    "Siège / qualité": "Seat / member type",
    Mandat: "Mandate",
    "Aucun membre ne correspond à ces critères.":
      "No members match these criteria.",
    "Voir la fiche": "View member details",
    "Voir {name}": "View {name}",
    "Modifier {name}": "Edit {name}",
    "Supprimer {name}": "Delete {name}",
    "Supprimer ce membre ?": "Delete this member?",
    "{name} sera retiré de l'annuaire, à condition de ne pas être référencé par une réunion, un scrutin ou une action.":
      "{name} will be removed from the directory if they are not referenced by a meeting, ballot, or action.",
    "En cours": "In progress",
    "À venir": "Upcoming",
    Terminé: "Completed",
    "Informations sur le membre et son mandat.":
      "Information about the member and their mandate.",
    "Mandat et siège": "Mandate and seat",
    "Nom complet": "Full name",
    "Adresse e-mail": "Email address",
    Téléphone: "Phone",
    "Non renseigné": "Not provided",
    Observations: "Notes",
    Aucune: "None",
    Qualité: "Member type",
    "Début du mandat": "Mandate start",
    "Fin du mandat": "Mandate end",
    "Suppléant associé": "Associated substitute",
    "Titulaire associé": "Associated primary member",
    "Aucun membre associé sur cette période":
      "No associated member during this period",
    "Modifier le membre": "Edit member",
    Coordonnées: "Contact details",
    "Décisions et suivi des actions": "Decisions and action tracking",
    "Consultez les décisions adoptées et suivez les responsabilités et les échéances sur un tableau Kanban.":
      "Review adopted decisions and track responsibilities and deadlines on a Kanban board.",
    Décision: "Decision",
    "Nouvelle action": "New action",
    "Décisions adoptées": "Adopted decisions",
    "Actions en cours": "Actions in progress",
    "Actions terminées": "Completed actions",
    "Actions en retard": "Overdue actions",
    "Liste des actions": "Action list",
    "Chercher une décision...": "Search decisions...",
    "Chercher une action...": "Search actions...",
    Rechercher: "Search",
    "Toutes les priorités": "All priorities",
    "Toutes les décisions": "All decisions",
    Action: "Action",
    Responsable: "Assignee",
    Échéance: "Due date",
    Priorité: "Priority",
    "Aucune action trouvée.": "No actions found.",
    Retard: "Overdue",
    "Voir l'action": "View action",
    "Modifier l'action": "Edit action",
    "Supprimer l'action": "Delete action",
    "{count} action(s) affichée(s) sur {total}.":
      "{count} action(s) shown out of {total}.",
    "Aucune décision trouvée.": "No decisions found.",
    Référence: "Reference",
    "Actions liées": "Related actions",
    "Voir la décision": "View decision",
    "Supprimer la décision": "Delete decision",
    "{count} décision(s) affichée(s) sur {total}.":
      "{count} decision(s) shown out of {total}.",
    Kanban: "Kanban",
    "Ajouter dans {status}": "Add to {status}",
    "Déplacer {title}": "Move {title}",
    "Détails de {title}": "Details for {title}",
    "Non attribué": "Unassigned",
    "Glisse une action ici": "Drop an action here",
    "Saisis les cartes par la poignée pour les déplacer.":
      "Drag cards by their handle to move them.",
    "Effacez les filtres pour déplacer les cartes.":
      "Clear the filters to move cards.",
    "Colonne limitée à {count} cartes. Consultez la liste pour voir toutes les actions.":
      "This column shows up to {count} cards. Open the list to see all actions.",
    "En retard": "Overdue",
    Haute: "High",
    Normale: "Normal",
    Basse: "Low",
    "À faire": "To do",
    Adoptée: "Adopted",
    Rejetée: "Rejected",
    "En attente": "Pending",
    "Modifier la décision": "Edit decision",
    "Nouvelle décision": "New decision",
    "Décision fictive rattachée à une réunion du comité, sans sauvegarde serveur.":
      "Sample decision linked to a committee meeting, not saved to a server.",
    "Intitulé de la décision *": "Decision title *",
    "Ex. Valider le calendrier des soutenances":
      "e.g. Approve the defense schedule",
    "Réunion concernée *": "Related meeting *",
    "Sélectionner une réunion": "Select a meeting",
    "Statut *": "Status *",
    "Contenu et contexte de la décision...": "Decision content and context...",
    "Les résultats des votes et le calcul du quorum seront traités dans un module séparé.":
      "Voting results and quorum calculation will be handled in a separate module.",
    "Le titre, la réunion et la date sont obligatoires.":
      "Title, meeting, and date are required.",
    "Créer la décision": "Create decision",
    "Votre rôle ne permet pas de créer une décision.":
      "Your role does not allow you to create a decision.",
    "Une décision doit être liée à une réunion en cours et rester en attente.":
      "A decision must be linked to an ongoing meeting and remain pending.",
    "Cette référence de décision existe déjà.":
      "This decision reference already exists.",
    "Attribuez une responsabilité, une échéance et un statut.":
      "Assign an owner, deadline, and status.",
    "Modifiez les informations de suivi. Le statut se change depuis la liste ou les détails.":
      "Edit the tracking information. Change the status from the list or details.",
    "Le responsable sélectionné n'existe plus dans l'annuaire.":
      "The selected assignee is no longer in the directory.",
    "La date d'échéance de l'action est invalide.": "The due date is invalid.",
    "L'action doit être liée à une décision adoptée (ou rester sans décision).":
      "Link the action to an adopted decision or leave it unlinked.",
    "L'échéance d'une action ne peut précéder la décision associée.":
      "The due date cannot precede the linked decision.",
    "Décision introuvable.": "Decision not found.",
    "Action introuvable.": "Action not found.",
    "La position n’est plus disponible dans la colonne cible.":
      "That position is no longer available in the target column.",
    "L’action figure dans un PV signé ou archivé.":
      "The action appears in signed or archived minutes.",
    "Une capture de PV doit être vérifiée avant la suppression.":
      "A minutes snapshot must be checked before deletion.",
    "Intitulé de l'action *": "Action title *",
    "Ex. Préparer la synthèse du rapport": "e.g. Prepare the report summary",
    "Décision associée (facultatif)": "Related decision (optional)",
    "Sans décision associée": "No related decision",
    "Sélectionner un membre": "Select a member",
    "Échéance *": "Due date *",
    "État d'avancement": "Progress status",
    "Le titre, le responsable et l'échéance sont obligatoires.":
      "Title, assignee, and due date are required.",
    "Créer l'action": "Create action",
    "Documents et procès-verbaux": "Documents and meeting minutes",
    "Retrouvez les documents du comité et préparez les comptes rendus des réunions dans un espace de travail clair.":
      "Find committee documents and prepare meeting minutes in a clear workspace.",
    Bibliothèque: "Library",
    "Procès-verbaux": "Meeting minutes",
    Documents: "Documents",
    Archivés: "Archived",
    "Bibliothèque documentaire": "Document library",
    "Classement, versions et rattachement aux réunions.":
      "Organization, versions, and links to meetings.",
    "Ajouter un document": "Add document",
    "Rechercher un document…": "Search documents…",
    "Filtrer par type": "Filter by type",
    "Tous les types": "All types",
    "Tous les statuts": "All statuses",
    Brouillon: "Draft",
    Archivé: "Archived",
    Version: "Version",
    "Mise à jour": "Updated",
    Consulter: "View",
    "Aucun document ne correspond à ces critères.":
      "No documents match these criteria.",
    "Préparation, relecture et simulation de validation des comptes rendus.":
      "Preparation, review, and simulated approval of meeting minutes.",
    "Nouveau procès-verbal": "New meeting minutes",
    "Mis à jour le {date} · v{version}": "Updated {date} · v{version}",
    "Créez un premier procès-verbal.":
      "Create the first set of meeting minutes.",
    "Sélectionnez une réunion sans procès-verbal associé.":
      "Select a meeting without associated minutes.",
    "Choisir une réunion": "Choose a meeting",
    "Créer le brouillon": "Create draft",
    "Modifier le document": "Edit document",
    "Informations fictives conservées uniquement pendant cette session.":
      "Sample information is kept only for this session.",
    "Ex. Rapport de la commission pédagogique":
      "e.g. Teaching committee report",
    "Accès (simulation)": "Access (simulation)",
    "Non rattaché": "Not linked",
    "Objet ou résumé du document…": "Purpose or summary of the document…",
    "Fichier local (facultatif)": "Local file (optional)",
    "Taille maximale du fichier : 10 Mo.": "Maximum file size: 10 MB.",
    "Pour remplacer le fichier, utilisez « Ajouter une version » dans la fiche du document.":
      "To replace the file, use “Add a version” in the document details.",
    "Ajouter le document": "Add document",
    "Le titre du document est obligatoire.": "Document title is required.",
    "Taille maximale : 10 Mo.": "Maximum size: 10 MB.",
    "Informations et historique des versions du document.":
      "Document information and version history.",
    "Accès simulé": "Simulated access",
    "Dernière modification": "Last modified",
    "Historique des versions": "Version history",
    "Les fichiers fictifs du modèle ne sont pas téléchargeables.":
      "Sample files from the template cannot be downloaded.",
    "Ajouter une version": "Add a version",
    "Nouveau fichier (max. 10 Mo)": "New file (max. 10 MB)",
    "Note de version (facultative)": "Version note (optional)",
    "Enregistrer la version": "Save version",
    "Version {number} · {filename}": "Version {number} · {filename}",
    "Fichier local": "Local file",
    Fictif: "Sample",
    "Aucune version de fichier. Ajoutez un document local.":
      "No file versions. Add a local document.",
    "Modifier les informations": "Edit information",
    "Sélectionnez un fichier.": "Select a file.",
    "Fichier supérieur à 10 Mo.": "File exceeds 10 MB.",
    "Votes et résultats": "Votes and results",
    "Organisez les scrutins et consultez leurs résultats.":
      "Organize ballots and view their results.",
    "Nouveau scrutin": "New ballot",
    Total: "Total",
    Adoptés: "Adopted",
    Scrutins: "Ballots",
    "Sélectionnez une décision pour consulter ou modifier son vote.":
      "Select a decision to view or change its ballot.",
    "Rechercher un scrutin": "Search ballots",
    "Rechercher…": "Search…",
    "Filtrer les scrutins": "Filter ballots",
    Clôturés: "Closed",
    "Décision sans titre": "Untitled decision",
    "Aucun scrutin ne correspond à cette recherche.":
      "No ballots match this search.",
    "Scrutin sélectionné": "Selected ballot",
    "Décision inconnue": "Unknown decision",
    "Réunion inconnue": "Unknown meeting",
    "Effacer les votes": "Clear votes",
    Clôturer: "Close",
    "Rouvrir le scrutin": "Reopen ballot",
    "Quorum de participation": "Participation quorum",
    "● Atteint": "● Reached",
    "○ Non atteint": "○ Not reached",
    "sièges représentés": "seats represented",
    "minimum requis :": "minimum required:",
    "Seuil requis": "Required threshold",
    "% des sièges": "% of seats",
    "Participation au quorum": "Quorum participation",
    "Participation : {percent} %": "Participation: {percent}%",
    "{count} vote(s) enregistré(s)": "{count} vote(s) recorded",
    "Présences et votes": "Attendance and votes",
    Résultats: "Results",
    "Créez un scrutin pour commencer.": "Create a ballot to get started.",
    "Clôturer le scrutin ?": "Close the ballot?",
    "Le résultat sera calculé à partir des présences et des votes enregistrés. Un quorum non atteint empêchera l'adoption. Cette simulation pourra être rouverte.":
      "The result will be calculated from attendance and recorded votes. A quorum not reached will prevent adoption. This simulation can be reopened.",
    "Votes par siège": "Votes by seat",
    "Chaque siège dispose d'une seule voix. Gérez les présences uniquement si nécessaire.":
      "Each seat has one vote. Manage attendance only when necessary.",
    "Chaque siège dispose d'une seule voix. Les présences proviennent de la réunion associée.":
      "Each seat has one vote. Attendance comes from the associated meeting.",
    "Présences enregistrées dans la réunion":
      "Attendance recorded in the meeting",
    "Le scrutin est clôturé. Les présences et les votes de ce scrutin sont figés.":
      "The ballot is closed. Its attendance and votes are frozen.",
    "Les présences se modifient dans les détails de la réunion. Le quorum et les représentants sont actualisés automatiquement.":
      "Change attendance in the meeting details. Quorum and representatives update automatically.",
    "{votes} / {seats} bulletin(s) enregistré(s)":
      "{votes} / {seats} ballot(s) recorded",
    "Aucun représentant présent": "No representative present",
    "{kind} habilité à voter": "{kind} eligible to vote",
    "Activez la présence d'un titulaire ou suppléant pour voter":
      "Mark a primary or substitute member present to vote",
    "Choix du vote": "Vote choice",
    "Vote du siège {seat}": "Vote for seat {seat}",
    "Vote enregistré : {vote}": "Vote recorded: {vote}",
    "Gérer les présences": "Manage attendance",
    Titulaire: "Primary member",
    Suppléant: "Substitute",
    "Si les deux sont présents, le titulaire garde la priorité. Changer de représentant efface le vote précédent du siège.":
      "If both are present, the primary member has priority. Changing the representative clears the seat's previous vote.",
    "Aucun siège actif pour la date de cette réunion.":
      "No active seats for this meeting date.",
    "Le scrutin est clôturé. Rouvrez la simulation pour modifier les présences ou les votes.":
      "The ballot is closed. Reopen the simulation to change attendance or votes.",
    "Simulation locale : les choix et les présences ne sont pas enregistrés après actualisation de la page.":
      "Local simulation: choices and attendance are not saved after refreshing the page.",
    Présent: "Present",
    Vacant: "Vacant",
    Pour: "For",
    Contre: "Against",
    Abstention: "Abstain",
    "Résultat du scrutin": "Ballot result",
    "Répartition des bulletins et état de la décision.":
      "Ballot distribution and decision status.",
    "Issue du scrutin": "Ballot outcome",
    "En attente de clôture": "Awaiting closure",
    "Décision finale (simulation)": "Final decision (simulation)",
    "Le décompte est provisoire tant que le scrutin reste ouvert.":
      "The count is provisional while the ballot remains open.",
    "Le nombre de sièges représentés ne permet pas de valider la décision.":
      "The number of represented seats is insufficient to approve the decision.",
    "Les voix Pour dépassent les voix Contre.":
      "Votes For outnumber votes Against.",
    "Les voix Pour ne dépassent pas les voix Contre.":
      "Votes For do not outnumber votes Against.",
    "Répartition des voix": "Vote distribution",
    "Répartition des bulletins": "Ballot distribution",
    "{count} bulletins enregistrés · {uncast} siège(s) représenté(s) sans bulletin":
      "{count} ballots recorded · {uncast} represented seat(s) without a ballot",
    "Participation et quorum": "Participation and quorum",
    "Seuil requis : {count} sièges ({percent} %)":
      "Required threshold: {count} seats ({percent}%)",
    "Quorum atteint": "Quorum reached",
    "Quorum non atteint": "Quorum not reached",
    "Détail des voix par siège": "Vote details by seat",
    Représentant: "Representative",
    Vote: "Vote",
    "Non voté": "Not voted",
    Absent: "Absent",
    "Mode de calcul : quorum sur les sièges représentés et majorité simple (Pour > Contre). Les abstentions comptent pour le quorum, pas pour la majorité. Le règlement réel devra être vérifié avant tout usage officiel.":
      "Calculation method: quorum based on represented seats and simple majority (For > Against). Abstentions count toward quorum, not the majority. Verify the applicable rules before official use.",
    "Nouveau scrutin simulé": "New simulated ballot",
    "Choisissez une décision fictive. La présence, le quorum et les bulletins pourront être configurés ensuite.":
      "Choose a sample decision. Attendance, quorum, and ballots can be configured later.",
    "Décision à soumettre au vote": "Decision to put to a vote",
    "Choisir une décision": "Choose a decision",
    "Toutes les décisions possèdent déjà un scrutin.":
      "Every decision already has a ballot.",
    "Une seule simulation par décision pour cette première version.":
      "Only one simulation per decision in this initial version.",
    "Créer le scrutin": "Create ballot",
    "Le scrutin est ouvert": "Ballot is open",
    "Le scrutin est clôturé": "Ballot is closed",
    "Mon profil": "My profile",
    "Espace personnel": "Personal space",
    "Modifiez vos coordonnées et les informations principales de votre profil.":
      "Update your contact details and main profile information.",
    "Votre profil": "Your profile",
    "Membre du comité scientifique": "Scientific committee member",
    "E-mail non renseigné": "Email not provided",
    "Téléphone non renseigné": "Phone not provided",
    "Département non renseigné": "Department not provided",
    "Informations personnelles": "Personal information",
    "Modifier mon profil": "Edit my profile",
    "Les champs marqués d’un astérisque sont obligatoires.":
      "Fields marked with an asterisk are required.",
    "Prénom *": "First name *",
    "Nom *": "Last name *",
    "Votre prénom": "Your first name",
    "Votre nom": "Your last name",
    "Fonction ou poste": "Role or position",
    Département: "Department",
    Présentation: "About",
    "Quelques informations complémentaires…": "A few additional details…",
    "Modifications non enregistrées": "Unsaved changes",
    "Informations à jour": "Information is up to date",
    Enregistrer: "Save",
    "Le stockage local n’est pas disponible dans ce navigateur.":
      "Local storage is unavailable in this browser.",
    "Renseignez votre prénom et votre nom.": "Enter your first and last name.",
    "Vos informations ont été enregistrées.":
      "Your information has been saved.",
    "Impossible d’enregistrer le profil dans ce navigateur.":
      "Could not save the profile in this browser.",
    "Le profil a été réinitialisé.": "The profile has been reset.",
    "Impossible de réinitialiser le profil dans ce navigateur.":
      "Could not reset the profile in this browser.",
    "Tableau de bord": "Dashboard",
    "Voir tout": "View all",
    "Réunions planifiées": "Scheduled meetings",
    "Les prochaines réunions planifiées": "Upcoming scheduled meetings",
    "Aucune réunion planifiée.": "No scheduled meetings.",
    "Avancement des actions": "Action progress",
    "Répartition par statut": "Breakdown by status",
    "actions au total": "total actions",
    "{percent} % terminées": "{percent}% completed",
    "Actions à suivre": "Actions to track",
    "Les prochaines échéances à suivre": "Upcoming deadlines to track",
    "Annuaire et mandats": "Directory and mandates",
    "Accès rapides": "Quick links",
    "Les changements des autres modules ne sont pas encore synchronisés.":
      "Changes in the other modules are not synchronized yet.",
    "Département d'informatique": "Department of Computer Science",
    "Consultez les réunions à venir, suivez les décisions et gardez un aperçu des activités du comité.":
      "See upcoming meetings, track decisions, and keep an overview of committee activity.",
    "Documents à consulter": "Documents to review",
    "Votes en cours": "Open ballots",
    Réunions: "Meetings",
    Membres: "Members",
    Votes: "Votes",
    Agenda: "Agenda",
    Début: "Start",
    Fin: "End",
    "Ce siège possède déjà un membre « {kind} » pour une période chevauchante ({name}).":
      "This seat already has a {kind} member during an overlapping period ({name}).",
    "Numéro de téléphone": "Phone number",
    "Procès-verbal": "Meeting minutes",
    Rapport: "Report",
    Convocation: "Meeting notice",
    Autre: "Other",
    Comité: "Committee",
    Présidence: "Chair",
    Archives: "Archives",
    "Document de séance": "Meeting document",
    "Consultation des documents, décisions et PV archivés. Les éléments archivés sont en lecture seule.":
      "Browse archived documents, decisions, and minutes. Archived items are read-only.",
    "Filtrer par réunion": "Filter by meeting",
    "Filtrer par type de document": "Filter by document type",
    "Filtrer par date d’archivage": "Filter by archive date",
    "Rechercher dans les archives": "Search archives",
    "Toutes les réunions": "All meetings",
    "Aucune archive pour le moment.": "No archived items yet.",
    "Décisions à archiver": "Decisions to archive",
    "Responsable inconnu": "Unknown archivist",
    "Archiver définitivement ce document ?":
      "Archive this document permanently?",
    "Archiver définitivement ce PV signé ?":
      "Archive these signed minutes permanently?",
    "Archiver cette décision ?": "Archive this decision?",
    "Feuille de présence liée à la réunion":
      "Attendance sheet linked to the meeting",
    "Les présences sont reprises automatiquement depuis la réunion.":
      "Attendance is filled automatically from the meeting.",
    "État de la réunion": "Meeting status",
    Démarrée: "Started",
    Clôturée: "Closed",
    "Suppléants présents": "Substitutes present",
    "remplaçant du titulaire": "replacing a full member",
    "Actions attribuées": "Assigned actions",
    "Notes complémentaires du secrétaire": "Secretary’s additional notes",
    "Soumis par {name} le {date}": "Submitted by {name} on {date}",
    "Responsable archives": "Archive manager",
    Administrateur: "Administrator",
    "Cette adresse e-mail est déjà utilisée par un autre membre.":
      "This email address is already used by another member.",
    Terminées: "Completed",
    "Monter {title}": "Move {title} up",
    "Descendre {title}": "Move {title} down",
    "Début du mandat *": "Mandate start *",
    "Qualité *": "Member type *",
    Siège: "Seat",
    "Cette décision est liée à des actions. Elle doit rester adoptée ou ces actions doivent être dissociées.":
      "This decision is linked to actions. It must remain adopted or those actions must be unlinked.",
    "Aucune description.": "No description.",
    "Réunion associée": "Related meeting",
    "Actions de suivi": "Follow-up actions",
    "Détails de la décision et actions de suivi associées.":
      "Decision details and associated follow-up actions.",
    "Aucune action associée.": "No associated actions.",
    "Ajouter une action": "Add an action",
    "Détails de l'action et de son avancement.": "Action details and progress.",
    "Priorité haute": "High priority",
    "Décision rattachée": "Linked decision",
    "Confirmer la suppression ?": "Confirm deletion?",
    "Supprimer la décision {reference} ?": "Delete decision {reference}?",
    "Supprimer l'action « {title} » ?": "Delete action “{title}”?",
    "Cette décision comporte {count} action(s) liée(s). Dissocie ou supprime-les avant de supprimer cette décision.":
      "This decision has {count} linked action(s). Unlink or delete them before deleting this decision.",
    "L'opération est uniquement locale et peut être annulée en rechargeant la page.":
      "This operation is local and can be undone by reloading the page.",
    Document: "Document",
    Type: "Type",
    "Réunion *": "Meeting *",
    "Supprimer « {title} » de cette session ?":
      "Delete “{title}” from this session?",
    "Rechercher un document": "Search documents",
    "Télécharger {filename}": "Download {filename}",
    "Note de version": "Version note",
    "Brouillon enregistré en mémoire pour cette session.":
      "Draft saved in memory for this session.",
    "Ajoutez au moins un membre présent et un compte rendu avant de valider.":
      "Add at least one attendee and meeting minutes before approval.",
    "PV validé dans la simulation. Aucune signature réelle.":
      "Minutes approved in the simulation. No actual signature.",
    "PV rouvert en brouillon.": "Minutes reopened as a draft.",
    "Impossible d'ouvrir l'impression : autorisez les fenêtres contextuelles.":
      "Could not open the print dialog; allow pop-up windows.",
    "Imprimer / PDF": "Print / PDF",
    Rouvrir: "Reopen",
    "Contenu du procès-verbal": "Meeting minutes content",
    "Complétez le compte rendu et vérifiez les présences avant validation.":
      "Complete the minutes and check attendance before approval.",
    "Présents à la réunion": "Meeting attendees",
    Inconnu: "Unknown",
    "Présences simulées, indépendantes du module Votes.":
      "Simulated attendance, independent of the Votes module.",
    "Déroulement et échanges *": "Proceedings and discussion *",
    "Résumez les échanges et les conclusions…":
      "Summarize the discussion and conclusions…",
    "Actions, responsables ou échéances évoquées…":
      "Actions, assignees, or deadlines discussed…",
    Secrétaire: "Secretary",
    Président: "Chair",
    "Les champs sont verrouillés dans la maquette après validation. « Rouvrir » permet de les modifier à nouveau.":
      "Fields are locked in the prototype after approval. Use “Reopen” to edit them again.",
    Aperçu: "Preview",
    "Mis à jour automatiquement pendant la saisie.":
      "Updated automatically as you type.",
    "Réunion introuvable.": "Meeting not found.",
    "Comité scientifique · Procès-verbal":
      "Scientific committee · Meeting minutes",
    "Procès-verbal de réunion": "Meeting minutes",
    Présents: "Attendees",
    Aucun: "None",
    "Absents parmi les invités : {names}": "Absent among invitees: {names}",
    "Déroulement et échanges": "Proceedings and discussion",
    "À compléter…": "To be completed…",
    Décisions: "Decisions",
    "Aucune décision associée.": "No associated decisions.",
    "Séances à venir dans la démo": "Upcoming demo meetings",
    "À faire ou en cours": "To do or in progress",
    "Parmi {count} décisions": "Out of {count} decisions",
    "{count} notifications actives": "{count} active notifications",
    "Vue d'ensemble des réunions, décisions et actions du comité scientifique.":
      "Overview of committee meetings, decisions, and actions.",
    "Activité du comité · novembre 2026": "Committee activity · November 2026",
    "Espace du comité scientifique": "Scientific committee workspace",
    "Pilotez les activités du comité en un seul endroit.":
      "Manage committee activities in one place.",
    "Consultez les réunions à venir, suivez les décisions et gardez un œil sur les actions prioritaires.":
      "See upcoming meetings, track decisions, and keep an eye on priority actions.",
    "Gérer les réunions": "Manage meetings",
    "Consulter les réunions": "View meetings",
    "Indicateurs principaux": "Key metrics",
    "membres avec mandat en cours · Données fictives au 12 novembre 2026":
      "members with current mandates · Sample data as of November 12, 2026",
    "Actions : {todo} à faire, {progress} en cours et {done} terminées":
      "Actions: {todo} to do, {progress} in progress, and {done} completed",
    "{adopted} décisions adoptées, {pending} en attente, {rejected} rejetées":
      "{adopted} decisions adopted, {pending} pending, {rejected} rejected",
    "{count} / 1800 caractères": "{count} / 1800 characters",
    "À suivre": "To track",
    "Décisions du comité": "Committee decisions",
    "Bilan des décisions enregistrées": "Summary of recorded decisions",
    décisions: "decisions",
    Adoptées: "Adopted",
    "Activité récente": "Recent activity",
    "Dernières notifications": "Latest notifications",
    "Propositions et validations": "Proposals and approvals",
    "PV et rapports": "Minutes and reports",
    "Scrutins et résultats": "Ballots and results",
    "Retrouver les principaux espaces du comité":
      "Find the committee's main areas",
    Mois: "Month",
    Semaine: "Week",
    "Aujourd'hui": "Today",
    Ouvert: "Open",
    Clôturé: "Closed",
    Tous: "All",
    "Aperçu des scrutins": "Ballot overview",
    "Non désigné": "Not assigned",
    "Présence de {name}": "Attendance of {name}",
    Représenté: "Represented",
    "Non représenté": "Not represented",
    "Sièges représentés": "Represented seats",
    "Représentants éligibles (simulation)":
      "Eligible representatives (simulation)",
    "Simulation uniquement :": "Simulation only:",
    "Les présences simulées sont enregistrées sur ce navigateur. Le titulaire présent est prioritaire sur le suppléant. Pour une réunion, utilisez sa feuille de présence.":
      "Simulated attendance is saved in this browser. A present full member takes priority over the alternate. Use a meeting's attendance sheet to record its attendance.",
    "Impossible d’enregistrer les présences simulées.":
      "Could not save simulated attendance.",
    "Aucun mandat en cours pour ce siège.": "This seat has no active mandate.",
    "Représentant éligible :": "Eligible representative:",
    "Aucun représentant éligible pour ce siège":
      "No eligible representative for this seat",
    "Le nom, l'adresse e-mail et les dates du mandat sont obligatoires.":
      "Name, email address, and mandate dates are required.",
    "Renseigne une adresse e-mail valide.": "Enter a valid email address.",
    "La fin du mandat doit être postérieure ou égale à sa date de début.":
      "The mandate end date must be on or after its start date.",
    "Modifier un membre": "Edit member",
    "Coordonnées, rôle et affectation d'un siège.":
      "Contact details, role, and seat assignment.",
    "Identité et rôle": "Identity and role",
    "Mandat et suppléance": "Mandate and substitute",
    "Nom complet *": "Full name *",
    "Adresse e-mail *": "Email address *",
    "Téléphone (facultatif)": "Phone (optional)",
    "Fonction au comité *": "Committee role *",
    "Choisir un rôle": "Choose a role",
    "Informations complémentaires (facultatif)":
      "Additional information (optional)",
    "Siège au comité *": "Committee seat *",
    "Un siège ne peut avoir qu'un titulaire et un suppléant sur une même période. Si le titulaire est absent, le suppléant peut représenter le siège : cette règle est uniquement simulée dans l'onglet « Sièges et suppléances ».":
      "A seat can have only one primary and one substitute member during the same period. If the primary member is absent, the substitute may represent the seat; this is simulated in the “Seats and substitutes” tab.",
    "Ajouter le membre": "Add member",
  },

  ar: {
    "Espace du comité": "فضاء اللجنة",
    "Connectez-vous avec votre compte du comité.": "سجّل الدخول بحساب اللجنة.",
    "Session sécurisée": "جلسة آمنة",
    "Trop de tentatives. Réessayez plus tard.":
      "محاولات كثيرة. أعد المحاولة لاحقًا.",
    "Vérifiez le format et la longueur des champs.":
      "تحقق من تنسيق الحقول وطولها.",
    "Cette adresse n’est pas autorisée pour la connexion.":
      "لا يُسمح بتسجيل الدخول من عنوان التطبيق هذا.",
    "Connexion indisponible. Réessayez dans un instant.":
      "تسجيل الدخول غير متاح. أعد المحاولة بعد قليل.",
    "Votre session a pris fin. Reconnectez-vous.":
      "انتهت جلستك. سجّل الدخول مجددًا.",
    "Connexion en cours…": "جارٍ تسجيل الدخول…",
    "Vérification de la session…": "جارٍ التحقق من الجلسة…",
    "Session indisponible": "الجلسة غير متاحة",
    "La vérification de la session a échoué. Réessayez dans un instant.":
      "تعذّر التحقق من الجلسة. أعد المحاولة بعد قليل.",
    Réessayer: "إعادة المحاولة",
    "Déconnexion indisponible. Réessayez dans un instant.":
      "تسجيل الخروج غير متاح. أعد المحاولة بعد قليل.",
    "Déconnexion en cours…": "جارٍ تسجيل الخروج…",
    "Membre associé": "العضو المرتبط",
    "Consultez votre identité et gérez vos informations complémentaires.":
      "اطّلع على بيانات حسابك وأدر معلوماتك الإضافية.",
    "Les informations complémentaires sont enregistrées dans ce navigateur.":
      "تُحفظ المعلومات الإضافية في هذا المتصفح.",
    Archives: "الأرشيف",
    "Document de séance": "وثيقة الاجتماع",
    "Consultation des documents, décisions et PV archivés. Les éléments archivés sont en lecture seule.":
      "استعراض الوثائق والقرارات والمحاضر المؤرشفة. العناصر المؤرشفة للقراءة فقط.",
    "Filtrer par réunion": "تصفية حسب الاجتماع",
    "Filtrer par type de document": "تصفية حسب نوع الوثيقة",
    "Filtrer par date d’archivage": "تصفية حسب تاريخ الأرشفة",
    "Rechercher dans les archives": "البحث في الأرشيف",
    "Toutes les réunions": "كل الاجتماعات",
    "Aucune archive pour le moment.": "لا توجد عناصر مؤرشفة حالياً.",
    "Décisions à archiver": "قرارات بانتظار الأرشفة",
    "Responsable inconnu": "مسؤول أرشيف غير معروف",
    "Archiver définitivement ce document ?":
      "هل تريد أرشفة هذه الوثيقة نهائياً؟",
    "Archiver définitivement ce PV signé ?":
      "هل تريد أرشفة هذا المحضر الموقّع نهائياً؟",
    "Archiver cette décision ?": "هل تريد أرشفة هذا القرار؟",
    "Feuille de présence liée à la réunion": "ورقة الحضور المرتبطة بالاجتماع",
    "Les présences sont reprises automatiquement depuis la réunion.":
      "يتم جلب الحضور تلقائياً من بيانات الاجتماع.",
    "État de la réunion": "حالة الاجتماع",
    Démarrée: "بدأت",
    Clôturée: "اختُتمت",
    "Suppléants présents": "الأعضاء البدلاء الحاضرون",
    "remplaçant du titulaire": "نيابة عن العضو الأصيل",
    "Actions attribuées": "المهام المسندة",
    "Notes complémentaires du secrétaire": "ملاحظات إضافية من أمين السر",
    "Soumis par {name} le {date}": "قدمه {name} في {date}",
    "Président du comité": "رئيس اللجنة",
    "Responsable des archives": "مسؤول الأرشيف",
    "Membre du comité": "عضو اللجنة",
    "Membre suppléante": "عضوة بديلة",
    "Accès non autorisé": "الوصول غير مسموح",
    "Votre rôle ne permet pas de consulter cette page.":
      "لا يسمح دورك بعرض هذه الصفحة.",
    "Retour au tableau de bord": "العودة إلى لوحة المعلومات",
    Convocations: "الدعوات",
    "Non envoyées": "لم تُرسل",
    "Envoyées le {date}": "أُرسلت في {date}",
    "Envoyer les convocations": "إرسال الدعوات",
    "Renvoyer les convocations": "إعادة إرسال الدعوات",
    "Confirmer l'envoi des convocations à tous les participants ?":
      "هل تريد إرسال الدعوات إلى جميع المشاركين؟",
    "Les convocations ont été envoyées aux participants disposant d'un compte.":
      "أُرسلت الدعوات إلى المشاركين الذين لديهم حسابات تجريبية.",
    "Envoyer un rappel": "إرسال تذكير",
    "Envoyer un rappel aux participants disposant d’un compte actif ?":
      "هل تريد إرسال تذكير إلى المشاركين الذين لديهم حساب نشط؟",
    "Le rappel a été envoyé aux participants disposant d’un compte actif.":
      "أُرسل التذكير إلى المشاركين الذين لديهم حساب نشط.",
    "Envoyer un rappel à {name} ?": "هل تريد إرسال تذكير إلى {name}؟",
    "Le rappel a été envoyé au responsable de l’action.":
      "أُرسل التذكير إلى المسؤول عن الإجراء.",
    Absents: "غائبون",
    "Non renseignés": "غير محدد",
    "Marquer tous présents": "تحديد حضور الجميع",
    "Remplace le titulaire absent": "يعوض العضو الأصيل الغائب",
    "Procès-verbal à signer": "محضر بانتظار التوقيع",
    "Correction du procès-verbal": "طلب تصحيح المحضر",
    "Procès-verbal signé": "محضر موقّع",
    "Procès-verbal à archiver": "محضر جاهز للأرشفة",
    "Procès-verbal en attente de signature": "محضر بانتظار التوقيع",
    "Correction du procès-verbal demandée": "طُلب تصحيح المحضر",
    "Procès-verbal disponible pour archivage": "المحضر جاهز للأرشفة",
    "Progression du workflow": "مراحل سير الاجتماع",
    "Démarrer la réunion": "بدء الاجتماع",
    "Clôturer la réunion": "اختتام الاجتماع",
    "Rédiger le procès-verbal": "تحرير محضر الاجتماع",
    "Ouvrir le procès-verbal": "فتح محضر الاجتماع",
    "Consulter le procès-verbal signé": "عرض محضر الاجتماع الموقّع",
    "Confirmer le démarrage de cette réunion ?": "هل تؤكد بدء هذا الاجتماع؟",
    "Confirmer la clôture de cette réunion ?": "هل تؤكد اختتام هذا الاجتماع؟",
    "La réunion a démarré.": "بدأ الاجتماع.",
    "La réunion est clôturée.": "اختُتم الاجتماع.",
    "Clôturez tous les scrutins associés avant de clôturer la réunion.":
      "يجب إغلاق جميع عمليات التصويت المرتبطة قبل اختتام الاجتماع.",
    "La clôture est bloquée : {count} scrutin(s) sont encore ouverts.":
      "تعذر الاختتام: لا تزال عمليات التصويت مفتوحة ({count}).",
    "Points non traités : ils seront signalés dans le compte rendu sans bloquer la clôture.":
      "ستُذكر بنود جدول الأعمال غير المعالجة في المحضر ولا تمنع اختتام الاجتماع.",
    "Statut géré par le workflow de la réunion.":
      "تُدار حالة الاجتماع عبر سير العمل.",
    "Confirmer la signature simulée du PV ?":
      "هل تؤكد التوقيع التجريبي على المحضر؟",
    "Retourner ce PV au secrétaire pour correction ?":
      "هل تعيد المحضر إلى أمين السر للتصحيح؟",
    "Demander une correction": "طلب التصحيح",
    "Le PV a été retourné au secrétaire pour correction.":
      "أُعيد المحضر إلى أمين السر للتصحيح.",
    "Seul le secrétaire peut créer le PV pendant ou après une réunion démarrée.":
      "يمكن لأمين السر وحده إنشاء المحضر أثناء الاجتماع أو بعده.",
    "Un PV existe déjà pour cette réunion.": "يوجد محضر لهذا الاجتماع بالفعل.",
    "Un PV peut être créé pendant ou après la réunion.":
      "يمكن إنشاء المحضر أثناء الاجتماع أو بعده.",
    "Le statut du PV doit évoluer par une action métier dédiée.":
      "يجب تغيير حالة المحضر عبر إجراء مخصص في سير العمل.",
    "Le statut d'une réunion ne peut être modifié que par une action du workflow.":
      "لا يمكن تغيير حالة الاجتماع إلا عبر إجراء في سير العمل.",
    "Centre de notifications": "مركز الإشعارات",
    "Retrouvez les convocations, rappels, échéances des actions et avis de décisions du comité.":
      "اطلع على دعوات اللجنة وتذكيراتها ومواعيد الإجراءات وإشعارات القرارات.",
    "Résumé des notifications": "ملخص الإشعارات",
    "Réinitialiser les notifications": "إعادة تعيين الإشعارات",
    "État des notifications": "حالة الإشعارات",
    "Rechercher une notification": "ابحث عن إشعار",
    "{count} notification affichée": "عدد الإشعارات المعروضة: {count}",
    "{count} notifications affichées": "عدد الإشعارات المعروضة: {count}",
    "Réinitialiser les filtres": "إعادة تعيين عوامل التصفية",
    "À surveiller": "يتطلب المتابعة",
    "Non lue": "غير مقروءة",
    "Restaurer la notification": "استعادة الإشعار",
    "Archiver la notification": "أرشفة الإشعار",
    Restaurer: "استعادة",
    Archiver: "أرشفة",
    "{action} : {title}": "{action}: {title}",
    "Les exemples sont indépendants des autres modules. Les changements de réunions, d'actions et de décisions ne déclenchent pas automatiquement de notifications dans cette maquette.":
      "هذه الأمثلة مستقلة عن الوحدات الأخرى. لا تؤدي تغييرات الاجتماعات والإجراءات والقرارات إلى إنشاء إشعارات تلقائيًا في هذا النموذج.",
    "Ajoutez un exemple local à la boîte de réception, sans envoi réel.":
      "أضف مثالًا محليًا إلى صندوق الوارد دون إرسال فعلي.",
    "Type d'événement": "نوع الحدث",
    "Rappel de réunion": "تذكير باجتماع",
    "Échéance d'action": "موعد نهائي لإجراء",
    "Avis de décision": "إشعار بقرار",
    "Cet exemple sera marqué « non lu » et disparaîtra à la prochaine actualisation de la page.":
      "سيُعلّم هذا المثال بأنه غير مقروء وسيختفي عند تحديث الصفحة التالي.",
    "Ajouter l'exemple": "إضافة المثال",
    "Notification fictive": "إشعار تجريبي",
    "Élément associé": "العنصر المرتبط",
    "Marquer non lue": "تحديد كغير مقروء",
    "Marquer comme lue": "تحديد كمقروء",
    "Voir le module lié": "عرض الوحدة المرتبطة",
    "Retrouvez les événements importants du comité au même endroit.":
      "اعثر على أهم أحداث اللجنة في مكان واحد.",
    "Simuler une notification": "محاكاة إشعار",
    Actives: "نشطة",
    "Non lues": "غير مقروءة",
    Archivées: "مؤرشفة",
    "Boîte de réception": "صندوق الوارد",
    "Consultez et classez les dernières notifications.":
      "راجع الإشعارات الأخيرة ونظمها.",
    "Tout marquer lu": "تحديد الكل كمقروء",
    Réinitialiser: "إعادة تعيين",
    "Toutes les catégories": "كل الفئات",
    "Rechercher une notification...": "البحث في الإشعارات...",
    "Aucune notification à afficher": "لا توجد إشعارات لعرضها",
    "Modifiez les filtres, consultez un autre onglet ou simulez un nouvel événement.":
      "غيّر عوامل التصفية أو اعرض تبويبًا آخر أو حاكِ حدثًا جديدًا.",
    "Créer une notification": "إنشاء إشعار",
    "Gestion des réunions": "إدارة الاجتماعات",
    "Consultez les réunions, leurs participants et leurs ordres du jour.":
      "اطّلع على الاجتماعات والمشاركين فيها وجداول أعمالها.",
    "Planifiez les réunions du comité, sélectionnez les participants et préparez les ordres du jour.":
      "خطط لاجتماعات اللجنة، واختر المشاركين، وأعد جداول الأعمال.",
    "Nouvelle réunion": "اجتماع جديد",
    "Total réunions": "إجمالي الاجتماعات",
    Planifiée: "مجدول",
    Planifiées: "مجدولة",
    Terminée: "مكتمل",
    Annulée: "ملغى",
    Toutes: "الكل",
    Liste: "قائمة",
    Calendrier: "التقويم",
    "Rechercher une réunion...": "ابحث عن اجتماع...",
    "Filtrer par statut": "تصفية حسب الحالة",
    Réunion: "الاجتماع",
    "Date et heure": "التاريخ والوقت",
    Salle: "القاعة",
    Participants: "المشاركون",
    Statut: "الحالة",
    Actions: "الإجراءات",
    "Aucune réunion ne correspond aux filtres.":
      "لا توجد اجتماعات تطابق عوامل التصفية.",
    Détails: "التفاصيل",
    Modifier: "تعديل",
    "{count} réunion(s) affichée(s) sur {total}.":
      "يتم عرض {count} من أصل {total} اجتماعًا.",
    "Créer une réunion": "إنشاء اجتماع",
    "Modifier la réunion": "تعديل الاجتماع",
    "Informations, participants et ordre du jour.":
      "معلومات الاجتماع والمشاركون وجدول الأعمال.",
    Informations: "المعلومات",
    "Ordre du jour": "جدول الأعمال",
    "Titre *": "العنوان *",
    "Ex. Réunion ordinaire du comité": "مثال: اجتماع اللجنة الدوري",
    "Date *": "التاريخ *",
    "Début *": "البداية *",
    "Fin *": "النهاية *",
    "Salle / lieu *": "القاعة / المكان *",
    "Ex. Salle B12": "مثال: القاعة B12",
    Description: "الوصف",
    "Objectifs et contexte de la réunion": "أهداف الاجتماع وسياقه",
    "Sélectionne les membres invités à cette réunion.":
      "اختر الأعضاء المدعوين إلى هذا الاجتماع.",
    "Ajoute les points à discuter, choisis leur auteur et leur état de validation.":
      "أضف الموضوعات للمناقشة واختر مقدمها وحالة اعتمادها.",
    "Nouveau point à l'ordre du jour": "موضوع جديد في جدول الأعمال",
    "Ex. Présentation des dossiers pédagogiques": "مثال: عرض الملفات التعليمية",
    "Ajouter le point": "إضافة الموضوع",
    "Aucun point ajouté.": "لم تتم إضافة أي موضوع.",
    "Point {number}": "الموضوع {number}",
    "Proposé par {name}": "مقدم من {name}",
    Monter: "نقل لأعلى",
    Descendre: "نقل لأسفل",
    Supprimer: "حذف",
    Membre: "عضو",
    Annuler: "إلغاء",
    "Enregistrer les modifications": "حفظ التغييرات",
    "Créer la réunion": "إنشاء الاجتماع",
    "Renseigne le titre, la date, les horaires et la salle.":
      "أدخل العنوان والتاريخ والوقت والقاعة.",
    "L'heure de fin doit être postérieure à l'heure de début.":
      "يجب أن يكون وقت الانتهاء بعد وقت البدء.",
    "Les points de l'ordre du jour ne peuvent pas être vides.":
      "لا يمكن أن تكون موضوعات جدول الأعمال فارغة.",
    "Informations et participants de la réunion.":
      "معلومات الاجتماع والمشاركون.",
    "{count} membre(s) invité(s)": "{count} عضوًا مدعوًا",
    "Aucune description renseignée.": "لم يتم إدخال وصف.",
    "Aucun participant sélectionné.": "لم يتم اختيار مشاركين.",
    "Aucun point à l'ordre du jour.": "لا توجد موضوعات في جدول الأعمال.",
    Fermer: "إغلاق",
    "À examiner": "قيد المراجعة",
    "Ordre du jour validé": "جدول الأعمال المعتمد",
    "Tous les points": "كل الموضوعات",
    Rejeté: "مرفوض",
    Validé: "معتمد",
    Proposé: "مقترح",
    "Comité scientifique": "اللجنة العلمية",
    "Ordres du jour": "جداول الأعمال",
    "Proposez des sujets, examinez les demandes et organisez les points retenus pour chaque réunion.":
      "اقترح الموضوعات، وراجع الطلبات، ونظم الموضوعات المعتمدة لكل اجتماع.",
    "Proposer un point": "اقتراح موضوع",
    "Profil actif": "الملف النشط",
    "Cette réunion est {status}. Son ordre du jour est consultable, mais sa modification est désactivée dans son état actuel.":
      "هذا الاجتماع {status}. يمكن الاطلاع على جدول أعماله، لكن لا يمكن تعديله في حالته الحالية.",
    Validés: "معتمد",
    Rejetés: "مرفوض",
    "Points de la réunion": "موضوعات الاجتماع",
    "Examinez les propositions et consultez l'ordre du jour officiel.":
      "راجع المقترحات واطلع على جدول الأعمال الرسمي.",
    "Rechercher un point": "ابحث عن موضوع",
    "Rechercher un point…": "ابحث عن موضوع…",
    "Afficher les points": "عرض الموضوعات",
    "Aucun point à afficher": "لا توجد موضوعات لعرضها",
    "Essayez une autre recherche.": "جرّب بحثًا آخر.",
    "Les propositions à examiner apparaîtront ici.":
      "ستظهر هنا المقترحات التي تنتظر المراجعة.",
    "Le président n'a pas encore validé de point.":
      "لم يعتمد الرئيس أي موضوع بعد.",
    "Aucun point pour cette réunion.": "لا توجد موضوعات لهذا الاجتماع.",
    "Monter ce point": "نقل هذا الموضوع لأعلى",
    "Descendre ce point": "نقل هذا الموضوع لأسفل",
    Voir: "عرض",
    Rejeter: "رفض",
    Valider: "اعتماد",
    Réexaminer: "إعادة المراجعة",
    Resoumettre: "إعادة الإرسال",
    "{count} point(s) affiché(s) sur {total} pour cette réunion.":
      "يتم عرض {count} من أصل {total} موضوعًا لهذا الاجتماع.",
    "Aperçu de l'ordre du jour validé": "معاينة جدول الأعمال المعتمد",
    "Aucun point validé pour cette réunion.":
      "لا توجد موضوعات معتمدة لهذا الاجتماع.",
    "Les points sont classés à l'aide des flèches (profil Président). Cet ordre est repris dans la fiche de la réunion.":
      "رتب الموضوعات باستخدام الأسهم (ملف الرئيس). سيظهر هذا الترتيب في تفاصيل الاجتماع.",
    "Rejeter la proposition": "رفض المقترح",
    "Motif du rejet *": "سبب الرفض *",
    "Précisez pourquoi ce sujet n'est pas retenu…":
      "وضح سبب عدم اختيار هذا الموضوع…",
    "Confirmer le rejet": "تأكيد الرفض",
    "Indiquez un motif pour expliquer le rejet au membre.":
      "أدخل سببًا لشرح رفض المقترح للعضو.",
    "Modifier ma proposition": "تعديل مقترحي",
    "La proposition est soumise à validation du président (simulation frontend).":
      "يخضع المقترح لموافقة الرئيس (محاكاة الواجهة).",
    "Proposé par": "مقدم من",
    "Intitulé du point *": "عنوان الموضوع *",
    "Ex. Examen des propositions de sujets de PFE":
      "مثال: مراجعة مقترحات مواضيع مشاريع التخرج",
    "Description / justification": "الوصف / المبررات",
    "Contexte, objectifs et éléments à examiner pendant la réunion…":
      "السياق والأهداف والعناصر التي ستناقش في الاجتماع…",
    "Pièces jointes (facultatives)": "المرفقات (اختياري)",
    "Jusqu'à 5 fichiers PDF, Word, image ou TXT, 10 Mo chacun. Fichiers conservés seulement dans ce navigateur.":
      "حتى 5 ملفات PDF أو Word أو صور أو TXT، بحد أقصى 10 ميغابايت لكل ملف. تحفظ الملفات في هذا المتصفح فقط.",
    "Retirer cette pièce jointe": "إزالة هذا المرفق",
    "Retirer {name}": "إزالة {name}",
    "Soumettre la proposition": "إرسال المقترح",
    "Le titre du point est obligatoire.": "عنوان الموضوع مطلوب.",
    "Le titre ne peut pas dépasser 150 caractères.":
      "يجب ألا يتجاوز العنوان 150 حرفًا.",
    Auteur: "المؤلف",
    "Proposé le": "تاريخ الاقتراح",
    Position: "الترتيب",
    "Point n° {number}": "الموضوع رقم {number}",
    "Examiné par": "تمت مراجعته بواسطة",
    "Motif du rejet": "سبب الرفض",
    "Pièces jointes": "المرفقات",
    "Aucune pièce jointe.": "لا توجد مرفقات.",
    Télécharger: "تنزيل",
    "Exemple fictif": "عنصر تجريبي",
    "Membres et mandats": "الأعضاء والعضويات",
    "Gérez l'annuaire, les fonctions, les périodes de mandat et les suppléants du comité scientifique.":
      "أدر دليل أعضاء اللجنة العلمية ومناصبهم وفترات عضويتهم وأعضاءهم البدلاء.",
    "Ajouter un membre": "إضافة عضو",
    "Total des membres": "إجمالي الأعضاء",
    "Mandats en cours": "العضويات الحالية",
    "Suppléants actifs": "الأعضاء البدلاء النشطون",
    "Mandats à échéance (90 j)": "عضويات تنتهي خلال 90 يومًا",
    "Annuaire des membres": "دليل الأعضاء",
    "Sièges et suppléances": "المقاعد والبدلاء",
    "Annuaire du comité": "دليل اللجنة",
    "{count} membre(s) affiché(s)": "يتم عرض {count} عضوًا",
    "Rechercher un membre": "ابحث عن عضو",
    "Nom, e-mail, fonction...": "الاسم والبريد الإلكتروني والمنصب...",
    "Filtrer par rôle": "تصفية حسب الدور",
    "Tous les rôles": "كل الأدوار",
    "Filtrer par mandat": "تصفية حسب العضوية",
    "Tous les mandats": "كل العضويات",
    Fonction: "المنصب",
    "Siège / qualité": "المقعد / الصفة",
    Mandat: "العضوية",
    "Aucun membre ne correspond à ces critères.":
      "لا يوجد أعضاء يطابقون هذه المعايير.",
    "Voir la fiche": "عرض تفاصيل العضو",
    "Voir {name}": "عرض {name}",
    "Modifier {name}": "تعديل {name}",
    "Supprimer {name}": "حذف {name}",
    "Supprimer ce membre ?": "هل تريد حذف هذا العضو؟",
    "{name} sera retiré de l'annuaire, à condition de ne pas être référencé par une réunion, un scrutin ou une action.":
      "سيتم حذف {name} من الدليل ما لم يكن مرتبطًا باجتماع أو اقتراع أو إجراء.",
    "En cours": "جارٍ",
    "À venir": "قادم",
    Terminé: "مكتمل",
    "Informations sur le membre et son mandat.": "معلومات عن العضو وعضويته.",
    "Mandat et siège": "العضوية والمقعد",
    "Nom complet": "الاسم الكامل",
    "Adresse e-mail": "البريد الإلكتروني",
    Téléphone: "الهاتف",
    "Non renseigné": "غير محدد",
    Observations: "ملاحظات",
    Aucune: "لا يوجد",
    Qualité: "الصفة",
    "Début du mandat": "بداية العضوية",
    "Fin du mandat": "نهاية العضوية",
    "Suppléant associé": "العضو البديل المرتبط",
    "Titulaire associé": "العضو الأساسي المرتبط",
    "Aucun membre associé sur cette période":
      "لا يوجد عضو مرتبط خلال هذه الفترة",
    "Modifier le membre": "تعديل العضو",
    Coordonnées: "معلومات الاتصال",
    "Décisions et suivi des actions": "القرارات ومتابعة الإجراءات",
    "Consultez les décisions adoptées et suivez les responsabilités et les échéances sur un tableau Kanban.":
      "راجع القرارات المعتمدة وتابع المسؤوليات والمواعيد النهائية على لوحة كانبان.",
    Décision: "القرار",
    "Nouvelle action": "إجراء جديد",
    "Décisions adoptées": "القرارات المعتمدة",
    "Actions en cours": "الإجراءات الجارية",
    "Actions terminées": "الإجراءات المكتملة",
    "Actions en retard": "الإجراءات المتأخرة",
    "Liste des actions": "قائمة الإجراءات",
    "Chercher une décision...": "ابحث عن قرار...",
    "Chercher une action...": "ابحث عن إجراء...",
    Rechercher: "بحث",
    "Toutes les priorités": "كل الأولويات",
    "Toutes les décisions": "كل القرارات",
    Action: "الإجراء",
    Responsable: "المسؤول",
    Échéance: "الموعد النهائي",
    Priorité: "الأولوية",
    "Aucune action trouvée.": "لم يتم العثور على إجراءات.",
    Retard: "متأخر",
    "Voir l'action": "عرض الإجراء",
    "Modifier l'action": "تعديل الإجراء",
    "Supprimer l'action": "حذف الإجراء",
    "{count} action(s) affichée(s) sur {total}.":
      "يتم عرض {count} من أصل {total} إجراء.",
    "Aucune décision trouvée.": "لم يتم العثور على قرارات.",
    Référence: "المرجع",
    Date: "التاريخ",
    "Actions liées": "الإجراءات المرتبطة",
    "Voir la décision": "عرض القرار",
    "Modifier la décision": "تعديل القرار",
    "Supprimer la décision": "حذف القرار",
    "{count} décision(s) affichée(s) sur {total}.":
      "يتم عرض {count} من أصل {total} قرار.",
    Kanban: "كانبان",
    "Ajouter dans {status}": "إضافة إلى {status}",
    "Déplacer {title}": "نقل {title}",
    "Détails de {title}": "تفاصيل {title}",
    "Non attribué": "غير مسند",
    "Glisse une action ici": "اسحب إجراءً إلى هنا",
    "Saisis les cartes par la poignée pour les déplacer.":
      "اسحب البطاقات من المقبض لنقلها.",
    "Effacez les filtres pour déplacer les cartes.":
      "أزل عوامل التصفية لنقل البطاقات.",
    "Colonne limitée à {count} cartes. Consultez la liste pour voir toutes les actions.":
      "يعرض العمود حتى {count} بطاقة. افتح القائمة لعرض جميع الإجراءات.",
    "En retard": "متأخر",
    Haute: "عالية",
    Normale: "عادية",
    Basse: "منخفضة",
    "À faire": "مطلوب",
    Adoptée: "معتمد",
    Rejetée: "مرفوض",
    "En attente": "قيد الانتظار",
    "Nouvelle décision": "قرار جديد",
    "Décision fictive rattachée à une réunion du comité, sans sauvegarde serveur.":
      "قرار تجريبي مرتبط باجتماع اللجنة، دون حفظ على الخادم.",
    "Intitulé de la décision *": "عنوان القرار *",
    "Ex. Valider le calendrier des soutenances": "مثال: اعتماد جدول المناقشات",
    "Réunion concernée *": "الاجتماع المعني *",
    "Sélectionner une réunion": "اختر اجتماعًا",
    "Statut *": "الحالة *",
    "Contenu et contexte de la décision...": "محتوى القرار وسياقه...",
    "Les résultats des votes et le calcul du quorum seront traités dans un module séparé.":
      "ستتم معالجة نتائج التصويت وحساب النصاب في وحدة منفصلة.",
    "Le titre, la réunion et la date sont obligatoires.":
      "العنوان والاجتماع والتاريخ مطلوبة.",
    "Créer la décision": "إنشاء القرار",
    "Votre rôle ne permet pas de créer une décision.":
      "لا يسمح دورك بإنشاء قرار.",
    "Une décision doit être liée à une réunion en cours et rester en attente.":
      "يجب ربط القرار باجتماع جارٍ وأن يبقى قيد الانتظار.",
    "Cette référence de décision existe déjà.": "مرجع هذا القرار موجود بالفعل.",
    "Attribuez une responsabilité, une échéance et un statut.":
      "حدد المسؤول والموعد النهائي والحالة.",
    "Modifiez les informations de suivi. Le statut se change depuis la liste ou les détails.":
      "عدّل معلومات المتابعة. غيّر الحالة من القائمة أو التفاصيل.",
    "Le responsable sélectionné n'existe plus dans l'annuaire.":
      "المسؤول المحدد لم يعد موجودًا في الدليل.",
    "La date d'échéance de l'action est invalide.": "الموعد النهائي غير صالح.",
    "L'action doit être liée à une décision adoptée (ou rester sans décision).":
      "اربط الإجراء بقرار معتمد أو اتركه دون قرار.",
    "L'échéance d'une action ne peut précéder la décision associée.":
      "لا يمكن أن يسبق الموعد النهائي تاريخ القرار المرتبط.",
    "Décision introuvable.": "القرار غير موجود.",
    "Action introuvable.": "الإجراء غير موجود.",
    "La position n’est plus disponible dans la colonne cible.":
      "لم يعد هذا الموضع متاحًا في العمود المستهدف.",
    "L’action figure dans un PV signé ou archivé.":
      "الإجراء وارد في محضر موقع أو مؤرشف.",
    "Une capture de PV doit être vérifiée avant la suppression.":
      "يجب التحقق من نسخة المحضر قبل الحذف.",
    "Intitulé de l'action *": "عنوان الإجراء *",
    "Ex. Préparer la synthèse du rapport": "مثال: إعداد ملخص التقرير",
    "Décision associée (facultatif)": "القرار المرتبط (اختياري)",
    "Sans décision associée": "دون قرار مرتبط",
    "Sélectionner un membre": "اختر عضوًا",
    "Échéance *": "الموعد النهائي *",
    "État d'avancement": "حالة التقدم",
    "Le titre, le responsable et l'échéance sont obligatoires.":
      "العنوان والمسؤول والموعد النهائي مطلوبة.",
    "Créer l'action": "إنشاء الإجراء",
    "Documents et procès-verbaux": "المستندات ومحاضر الاجتماعات",
    "Retrouvez les documents du comité et préparez les comptes rendus des réunions dans un espace de travail clair.":
      "اعثر على مستندات اللجنة وأعد محاضر الاجتماعات في مساحة عمل واضحة.",
    Bibliothèque: "المكتبة",
    "Procès-verbaux": "محاضر الاجتماعات",
    Documents: "المستندات",
    Archivés: "مؤرشفة",
    "Bibliothèque documentaire": "مكتبة المستندات",
    "Classement, versions et rattachement aux réunions.":
      "التصنيف والإصدارات والارتباط بالاجتماعات.",
    "Ajouter un document": "إضافة مستند",
    "Rechercher un document…": "ابحث عن مستند…",
    "Filtrer par type": "تصفية حسب النوع",
    "Tous les types": "كل الأنواع",
    "Tous les statuts": "كل الحالات",
    Brouillon: "مسودة",
    Archivé: "مؤرشف",
    Version: "الإصدار",
    "Mise à jour": "آخر تحديث",
    Consulter: "عرض",
    "Aucun document ne correspond à ces critères.":
      "لا توجد مستندات تطابق هذه المعايير.",
    "Préparation, relecture et simulation de validation des comptes rendus.":
      "إعداد محاضر الاجتماعات ومراجعتها ومحاكاة اعتمادها.",
    "Nouveau procès-verbal": "محضر اجتماع جديد",
    "Mis à jour le {date} · v{version}":
      "تم التحديث في {date} · الإصدار {version}",
    "Créez un premier procès-verbal.": "أنشئ أول محضر اجتماع.",
    "Sélectionnez une réunion sans procès-verbal associé.":
      "اختر اجتماعًا لا يرتبط بمحضر.",
    "Choisir une réunion": "اختر اجتماعًا",
    "Créer le brouillon": "إنشاء مسودة",
    "Modifier le document": "تعديل المستند",
    "Informations fictives conservées uniquement pendant cette session.":
      "تُحفظ المعلومات التجريبية خلال هذه الجلسة فقط.",
    "Ex. Rapport de la commission pédagogique": "مثال: تقرير اللجنة التعليمية",
    "Accès (simulation)": "الوصول (محاكاة)",
    "Non rattaché": "غير مرتبط",
    "Objet ou résumé du document…": "الغرض من المستند أو ملخصه…",
    "Fichier local (facultatif)": "ملف محلي (اختياري)",
    "Taille maximale du fichier : 10 Mo.":
      "الحد الأقصى لحجم الملف: 10 ميغابايت.",
    "Pour remplacer le fichier, utilisez « Ajouter une version » dans la fiche du document.":
      "لاستبدال الملف، استخدم «إضافة إصدار» في تفاصيل المستند.",
    "Ajouter le document": "إضافة المستند",
    "Le titre du document est obligatoire.": "عنوان المستند مطلوب.",
    "Taille maximale : 10 Mo.": "الحد الأقصى للحجم: 10 ميغابايت.",
    "Informations et historique des versions du document.":
      "معلومات المستند وسجل إصداراته.",
    "Accès simulé": "الوصول (محاكاة)",
    "Dernière modification": "آخر تعديل",
    "Historique des versions": "سجل الإصدارات",
    "Les fichiers fictifs du modèle ne sont pas téléchargeables.":
      "لا يمكن تنزيل الملفات التجريبية في النموذج.",
    "Ajouter une version": "إضافة إصدار",
    "Nouveau fichier (max. 10 Mo)": "ملف جديد (بحد أقصى 10 ميغابايت)",
    "Note de version (facultative)": "ملاحظة الإصدار (اختيارية)",
    "Enregistrer la version": "حفظ الإصدار",
    "Version {number} · {filename}": "الإصدار {number} · {filename}",
    "Fichier local": "ملف محلي",
    Fictif: "تجريبي",
    "Aucune version de fichier. Ajoutez un document local.":
      "لا توجد إصدارات للملف. أضف مستندًا محليًا.",
    "Modifier les informations": "تعديل المعلومات",
    "Sélectionnez un fichier.": "اختر ملفًا.",
    "Fichier supérieur à 10 Mo.": "حجم الملف أكبر من 10 ميغابايت.",
    "Votes et résultats": "التصويت والنتائج",
    "Organisez les scrutins et consultez leurs résultats.":
      "نظم عمليات الاقتراع واطلع على نتائجها.",
    "Nouveau scrutin": "اقتراع جديد",
    Total: "الإجمالي",
    Adoptés: "معتمدة",
    Scrutins: "عمليات الاقتراع",
    "Sélectionnez une décision pour consulter ou modifier son vote.":
      "اختر قرارًا لعرض التصويت أو تعديله.",
    "Rechercher un scrutin": "ابحث عن اقتراع",
    "Rechercher…": "بحث…",
    "Filtrer les scrutins": "تصفية الاقتراعات",
    Clôturés: "مغلقة",
    "Décision sans titre": "قرار بلا عنوان",
    "Aucun scrutin ne correspond à cette recherche.":
      "لا توجد اقتراعات تطابق هذا البحث.",
    "Scrutin sélectionné": "الاقتراع المحدد",
    "Décision inconnue": "قرار غير معروف",
    "Réunion inconnue": "اجتماع غير معروف",
    "Effacer les votes": "مسح الأصوات",
    Clôturer: "إغلاق",
    "Rouvrir le scrutin": "إعادة فتح الاقتراع",
    "Quorum de participation": "نصاب المشاركة",
    "● Atteint": "● مكتمل",
    "○ Non atteint": "○ غير مكتمل",
    "sièges représentés": "مقاعد ممثلة",
    "minimum requis :": "الحد الأدنى المطلوب:",
    "Seuil requis": "النسبة المطلوبة",
    "% des sièges": "% من المقاعد",
    "Participation au quorum": "المشاركة في النصاب",
    "Participation : {percent} %": "المشاركة: {percent}٪",
    "{count} vote(s) enregistré(s)": "تم تسجيل {count} صوت",
    "Présences et votes": "الحضور والتصويت",
    Résultats: "النتائج",
    "Créez un scrutin pour commencer.": "أنشئ اقتراعًا للبدء.",
    "Clôturer le scrutin ?": "هل تريد إغلاق الاقتراع؟",
    "Le résultat sera calculé à partir des présences et des votes enregistrés. Un quorum non atteint empêchera l'adoption. Cette simulation pourra être rouverte.":
      "ستُحسب النتيجة من الحضور والأصوات المسجلة. سيمنع عدم اكتمال النصاب اعتماد القرار. يمكن إعادة فتح هذه المحاكاة.",
    "Votes par siège": "الأصوات حسب المقعد",
    "Chaque siège dispose d'une seule voix. Gérez les présences uniquement si nécessaire.":
      "لكل مقعد صوت واحد. أدر الحضور عند الحاجة فقط.",
    "Chaque siège dispose d'une seule voix. Les présences proviennent de la réunion associée.":
      "لكل مقعد صوت واحد. تُستمدّ بيانات الحضور من الاجتماع المرتبط.",
    "Présences enregistrées dans la réunion": "الحضور المسجّل في الاجتماع",
    "Le scrutin est clôturé. Les présences et les votes de ce scrutin sont figés.":
      "أُغلق الاقتراع. تم تثبيت الحضور والأصوات لهذا الاقتراع.",
    "Les présences se modifient dans les détails de la réunion. Le quorum et les représentants sont actualisés automatiquement.":
      "يمكن تعديل الحضور من تفاصيل الاجتماع. يتم تحديث النصاب والممثلين تلقائياً.",
    "{votes} / {seats} bulletin(s) enregistré(s)":
      "تم تسجيل {votes} من أصل {seats} بطاقة اقتراع",
    "Aucun représentant présent": "لا يوجد ممثل حاضر",
    "{kind} habilité à voter": "{kind} مخول بالتصويت",
    "Activez la présence d'un titulaire ou suppléant pour voter":
      "حدد حضور عضو أساسي أو بديل للتصويت",
    "Choix du vote": "خيار التصويت",
    "Vote du siège {seat}": "التصويت للمقعد {seat}",
    "Vote enregistré : {vote}": "الصوت المسجل: {vote}",
    "Gérer les présences": "إدارة الحضور",
    Titulaire: "عضو أساسي",
    Suppléant: "عضو بديل",
    "Si les deux sont présents, le titulaire garde la priorité. Changer de représentant efface le vote précédent du siège.":
      "إذا حضر كلاهما، تكون الأولوية للعضو الأساسي. يؤدي تغيير الممثل إلى مسح الصوت السابق للمقعد.",
    "Aucun siège actif pour la date de cette réunion.":
      "لا توجد مقاعد نشطة في تاريخ هذا الاجتماع.",
    "Le scrutin est clôturé. Rouvrez la simulation pour modifier les présences ou les votes.":
      "الاقتراع مغلق. أعد فتح المحاكاة لتعديل الحضور أو الأصوات.",
    "Simulation locale : les choix et les présences ne sont pas enregistrés après actualisation de la page.":
      "محاكاة محلية: لا تُحفظ الخيارات والحضور بعد تحديث الصفحة.",
    Présent: "حاضر",
    Vacant: "شاغر",
    Pour: "مع",
    Contre: "ضد",
    Abstention: "امتناع",
    "Résultat du scrutin": "نتيجة الاقتراع",
    "Répartition des bulletins et état de la décision.":
      "توزيع بطاقات الاقتراع وحالة القرار.",
    "Issue du scrutin": "نتيجة الاقتراع",
    "En attente de clôture": "بانتظار الإغلاق",
    "Décision finale (simulation)": "القرار النهائي (محاكاة)",
    "Le décompte est provisoire tant que le scrutin reste ouvert.":
      "النتيجة مؤقتة ما دام الاقتراع مفتوحًا.",
    "Le nombre de sièges représentés ne permet pas de valider la décision.":
      "عدد المقاعد الممثلة لا يكفي لاعتماد القرار.",
    "Les voix Pour dépassent les voix Contre.":
      "عدد الأصوات المؤيدة أكبر من الأصوات المعارضة.",
    "Les voix Pour ne dépassent pas les voix Contre.":
      "عدد الأصوات المؤيدة لا يتجاوز الأصوات المعارضة.",
    "Répartition des voix": "توزيع الأصوات",
    "Répartition des bulletins": "توزيع بطاقات الاقتراع",
    "{count} bulletins enregistrés · {uncast} siège(s) représenté(s) sans bulletin":
      "تم تسجيل {count} بطاقة · {uncast} مقعد ممثل بلا بطاقة",
    "Participation et quorum": "المشاركة والنصاب",
    "Seuil requis : {count} sièges ({percent} %)":
      "الحد المطلوب: {count} مقعدًا ({percent}٪)",
    "Quorum atteint": "اكتمل النصاب",
    "Quorum non atteint": "لم يكتمل النصاب",
    "Détail des voix par siège": "تفاصيل الأصوات حسب المقعد",
    Représentant: "الممثل",
    Vote: "التصويت",
    "Non voté": "لم يصوت",
    Absent: "غائب",
    "Mode de calcul : quorum sur les sièges représentés et majorité simple (Pour > Contre). Les abstentions comptent pour le quorum, pas pour la majorité. Le règlement réel devra être vérifié avant tout usage officiel.":
      "طريقة الحساب: النصاب على أساس المقاعد الممثلة والأغلبية البسيطة (مع > ضد). تُحتسب حالات الامتناع للنصاب لا للأغلبية. يجب التحقق من اللوائح المعمول بها قبل أي استخدام رسمي.",
    "Nouveau scrutin simulé": "اقتراع تجريبي جديد",
    "Choisissez une décision fictive. La présence, le quorum et les bulletins pourront être configurés ensuite.":
      "اختر قرارًا تجريبيًا. يمكن ضبط الحضور والنصاب وبطاقات الاقتراع لاحقًا.",
    "Décision à soumettre au vote": "القرار المعروض للتصويت",
    "Choisir une décision": "اختر قرارًا",
    "Toutes les décisions possèdent déjà un scrutin.":
      "لكل القرارات اقتراع بالفعل.",
    "Une seule simulation par décision pour cette première version.":
      "اقتراع تجريبي واحد لكل قرار في هذا الإصدار الأول.",
    "Créer le scrutin": "إنشاء الاقتراع",
    "Mon profil": "ملفي الشخصي",
    "Espace personnel": "المساحة الشخصية",
    "Modifiez vos coordonnées et les informations principales de votre profil.":
      "عدّل معلومات الاتصال والبيانات الأساسية لملفك الشخصي.",
    "Votre profil": "ملفك الشخصي",
    "Membre du comité scientifique": "عضو اللجنة العلمية",
    "E-mail non renseigné": "لم يتم إدخال البريد الإلكتروني",
    "Téléphone non renseigné": "لم يتم إدخال الهاتف",
    "Département non renseigné": "لم يتم إدخال القسم",
    "Informations personnelles": "المعلومات الشخصية",
    "Modifier mon profil": "تعديل ملفي الشخصي",
    "Les champs marqués d’un astérisque sont obligatoires.":
      "الحقول التي تحمل علامة النجمة مطلوبة.",
    "Prénom *": "الاسم الأول *",
    "Nom *": "اسم العائلة *",
    "Votre prénom": "اسمك الأول",
    "Votre nom": "اسم عائلتك",
    "Fonction ou poste": "الدور أو المنصب",
    Département: "القسم",
    Présentation: "نبذة",
    "Quelques informations complémentaires…": "بعض المعلومات الإضافية…",
    "Modifications non enregistrées": "تغييرات غير محفوظة",
    "Informations à jour": "المعلومات محدثة",
    Enregistrer: "حفظ",
    "Le stockage local n’est pas disponible dans ce navigateur.":
      "التخزين المحلي غير متاح في هذا المتصفح.",
    "Renseignez votre prénom et votre nom.": "أدخل اسمك الأول واسم العائلة.",
    "Vos informations ont été enregistrées.": "تم حفظ معلوماتك.",
    "Impossible d’enregistrer le profil dans ce navigateur.":
      "تعذر حفظ الملف الشخصي في هذا المتصفح.",
    "Le profil a été réinitialisé.": "تمت إعادة تعيين الملف الشخصي.",
    "Impossible de réinitialiser le profil dans ce navigateur.":
      "تعذرت إعادة تعيين الملف الشخصي في هذا المتصفح.",
    "Tableau de bord": "لوحة التحكم",
    "Voir tout": "عرض الكل",
    "Réunions planifiées": "الاجتماعات المجدولة",
    "Les prochaines réunions planifiées": "الاجتماعات المجدولة القادمة",
    "Aucune réunion planifiée.": "لا توجد اجتماعات مجدولة.",
    "Avancement des actions": "تقدم الإجراءات",
    "Répartition par statut": "التوزيع حسب الحالة",
    "actions au total": "إجمالي الإجراءات",
    "{percent} % terminées": "اكتمل {percent}٪",
    "Actions à suivre": "إجراءات للمتابعة",
    "Les prochaines échéances à suivre": "المواعيد النهائية القادمة للمتابعة",
    "Annuaire et mandats": "الدليل والعضويات",
    "Accès rapides": "وصول سريع",
    "Les changements des autres modules ne sont pas encore synchronisés.":
      "لم تتم مزامنة التغييرات في الوحدات الأخرى بعد.",
    "Département d'informatique": "قسم علوم الحاسوب",
    "Consultez les réunions à venir, suivez les décisions et gardez un aperçu des activités du comité.":
      "اطلع على الاجتماعات القادمة، وتابع القرارات، وراقب أنشطة اللجنة.",
    "Documents à consulter": "مستندات للمراجعة",
    "Votes en cours": "اقتراعات جارية",
    Réunions: "الاجتماعات",
    Membres: "الأعضاء",
    Votes: "التصويت",
    Agenda: "جدول الأعمال",
    Début: "البداية",
    Fin: "النهاية",
    "Ce siège possède déjà un membre « {kind} » pour une période chevauchante ({name}).":
      "يوجد بالفعل عضو {kind} لهذا المقعد خلال فترة متداخلة ({name}).",
    Terminées: "مكتملة",
    "Monter {title}": "نقل {title} لأعلى",
    "Descendre {title}": "نقل {title} لأسفل",
    "Début du mandat *": "بداية العضوية *",
    "Qualité *": "الصفة *",
    Siège: "المقعد",
    "Cette décision est liée à des actions. Elle doit rester adoptée ou ces actions doivent être dissociées.":
      "هذا القرار مرتبط بإجراءات. يجب أن يظل معتمدًا أو يجب إلغاء ارتباط هذه الإجراءات.",
    "Aucune description.": "لا يوجد وصف.",
    "Réunion associée": "الاجتماع المرتبط",
    "Actions de suivi": "إجراءات المتابعة",
    "Détails de la décision et actions de suivi associées.":
      "تفاصيل القرار وإجراءات المتابعة المرتبطة به.",
    "Aucune action associée.": "لا توجد إجراءات مرتبطة.",
    "Ajouter une action": "إضافة إجراء",
    "Détails de l'action et de son avancement.": "تفاصيل الإجراء وتقدمه.",
    "Priorité haute": "أولوية عالية",
    "Décision rattachée": "القرار المرتبط",
    "Confirmer la suppression ?": "تأكيد الحذف؟",
    "Supprimer la décision {reference} ?": "حذف القرار {reference}؟",
    "Supprimer l'action « {title} » ?": "حذف الإجراء «{title}»؟",
    "Cette décision comporte {count} action(s) liée(s). Dissocie ou supprime-les avant de supprimer cette décision.":
      "يرتبط بهذا القرار {count} إجراء. ألغِ ارتباطها أو احذفها قبل حذف القرار.",
    "L'opération est uniquement locale et peut être annulée en rechargeant la page.":
      "هذه العملية محلية فقط ويمكن التراجع عنها بإعادة تحميل الصفحة.",
    Document: "المستند",
    Type: "النوع",
    "Réunion *": "الاجتماع *",
    "Supprimer « {title} » de cette session ?": "حذف «{title}» من هذه الجلسة؟",
    "Rechercher un document": "ابحث عن مستند",
    "Télécharger {filename}": "تنزيل {filename}",
    "Note de version": "ملاحظة الإصدار",
    "Brouillon enregistré en mémoire pour cette session.":
      "تم حفظ المسودة في ذاكرة هذه الجلسة.",
    "Ajoutez au moins un membre présent et un compte rendu avant de valider.":
      "أضف عضوًا حاضرًا واحدًا على الأقل ومحضرًا قبل الاعتماد.",
    "PV validé dans la simulation. Aucune signature réelle.":
      "تم اعتماد المحضر في المحاكاة. لا يوجد توقيع فعلي.",
    "PV rouvert en brouillon.": "أعيد فتح المحضر كمسودة.",
    "Impossible d'ouvrir l'impression : autorisez les fenêtres contextuelles.":
      "تعذر فتح نافذة الطباعة؛ اسمح بالنوافذ المنبثقة.",
    "Imprimer / PDF": "طباعة / PDF",
    Rouvrir: "إعادة الفتح",
    "Contenu du procès-verbal": "محتوى محضر الاجتماع",
    "Complétez le compte rendu et vérifiez les présences avant validation.":
      "أكمل المحضر وتحقق من الحضور قبل الاعتماد.",
    "Présents à la réunion": "الحاضرون في الاجتماع",
    Inconnu: "غير معروف",
    "Présences simulées, indépendantes du module Votes.":
      "حضور تجريبي مستقل عن وحدة التصويت.",
    "Déroulement et échanges *": "سير الاجتماع والنقاش *",
    "Résumez les échanges et les conclusions…": "لخص النقاشات والاستنتاجات…",
    "Actions, responsables ou échéances évoquées…":
      "الإجراءات أو المسؤولون أو المواعيد التي نوقشت…",
    Secrétaire: "أمين السر",
    Président: "الرئيس",
    "Les champs sont verrouillés dans la maquette après validation. « Rouvrir » permet de les modifier à nouveau.":
      "تُقفل الحقول في النموذج بعد الاعتماد. استخدم «إعادة الفتح» لتعديلها.",
    Aperçu: "معاينة",
    "Mis à jour automatiquement pendant la saisie.":
      "يتم التحديث تلقائيًا أثناء الكتابة.",
    "Réunion introuvable.": "الاجتماع غير موجود.",
    "Comité scientifique · Procès-verbal": "اللجنة العلمية · محضر الاجتماع",
    "Procès-verbal de réunion": "محضر اجتماع",
    Présents: "الحاضرون",
    Aucun: "لا يوجد",
    "Absents parmi les invités : {names}": "الغائبون من المدعوين: {names}",
    "Déroulement et échanges": "سير الاجتماع والنقاش",
    "À compléter…": "يُستكمل…",
    Décisions: "القرارات",
    "Aucune décision associée.": "لا توجد قرارات مرتبطة.",
    "Limite de {count} pièces jointes par proposition.":
      "الحد الأقصى {count} مرفقات لكل مقترح.",
    "Fichier refusé : {name}. Formats autorisés : PDF, DOC, DOCX, PNG, JPG, TXT ; 10 Mo maximum.":
      "تم رفض الملف {name}. التنسيقات المسموحة: PDF وDOC وDOCX وPNG وJPG وTXT؛ الحد الأقصى 10 ميغابايت.",
    "Séances à venir dans la démo": "اجتماعات تجريبية قادمة",
    "À faire ou en cours": "مطلوب أو جارٍ",
    "Parmi {count} décisions": "من أصل {count} قرار",
    "{count} notifications actives": "{count} إشعار نشط",
    "Vue d'ensemble des réunions, décisions et actions du comité scientifique.":
      "نظرة عامة على اجتماعات اللجنة العلمية وقراراتها وإجراءاتها.",
    "Activité du comité · novembre 2026": "نشاط اللجنة · نوفمبر 2026",
    "Espace du comité scientifique": "مساحة اللجنة العلمية",
    "Pilotez les activités du comité en un seul endroit.":
      "أدر أنشطة اللجنة من مكان واحد.",
    "Consultez les réunions à venir, suivez les décisions et gardez un œil sur les actions prioritaires.":
      "اطلع على الاجتماعات القادمة، وتابع القرارات، وراقب الإجراءات ذات الأولوية.",
    "Gérer les réunions": "إدارة الاجتماعات",
    "Consulter les réunions": "عرض الاجتماعات",
    "Indicateurs principaux": "المؤشرات الرئيسية",
    "membres avec mandat en cours · Données fictives au 12 novembre 2026":
      "أعضاء بعضويات سارية · بيانات تجريبية حتى 12 نوفمبر 2026",
    "Actions : {todo} à faire, {progress} en cours et {done} terminées":
      "الإجراءات: {todo} مطلوبة، و{progress} جارية، و{done} مكتملة",
    "{adopted} décisions adoptées, {pending} en attente, {rejected} rejetées":
      "{adopted} قرارًا معتمدًا، و{pending} قيد الانتظار، و{rejected} مرفوضًا",
    "{count} / 1800 caractères": "{count} / 1800 حرفًا",
    "À suivre": "للمتابعة",
    "Décisions du comité": "قرارات اللجنة",
    "Bilan des décisions enregistrées": "ملخص القرارات المسجلة",
    décisions: "قرارات",
    Adoptées: "معتمدة",
    "Activité récente": "النشاط الأخير",
    "Dernières notifications": "أحدث الإشعارات",
    "Propositions et validations": "المقترحات والاعتمادات",
    "PV et rapports": "المحاضر والتقارير",
    "Scrutins et résultats": "الاقتراعات والنتائج",
    "Retrouver les principaux espaces du comité":
      "العثور على أقسام اللجنة الرئيسية",
    Mois: "الشهر",
    Semaine: "الأسبوع",
    "Aujourd'hui": "اليوم",
    Ouvert: "مفتوح",
    Clôturé: "مغلق",
    Tous: "الكل",
    "Aperçu des scrutins": "نظرة عامة على الاقتراعات",
    "Non désigné": "غير معين",
    "Présence de {name}": "حضور {name}",
    Représenté: "مُمَثَّل",
    "Non représenté": "غير مُمَثَّل",
    "Sièges représentés": "المقاعد الممثلة",
    "Représentants éligibles (simulation)": "الممثلون المؤهلون (محاكاة)",
    "Simulation uniquement :": "محاكاة فقط:",
    "Les présences simulées sont enregistrées sur ce navigateur. Le titulaire présent est prioritaire sur le suppléant. Pour une réunion, utilisez sa feuille de présence.":
      "يُحفظ الحضور التجريبي في هذا المتصفح. تكون الأولوية للعضو الأساسي الحاضر على العضو البديل. لتسجيل حضور اجتماع، استخدم صفحة الحضور الخاصة به.",
    "Impossible d’enregistrer les présences simulées.":
      "تعذر حفظ الحضور التجريبي.",
    "Aucun mandat en cours pour ce siège.": "لا توجد ولاية سارية لهذا المقعد.",
    "Représentant éligible :": "الممثل المؤهل:",
    "Aucun représentant éligible pour ce siège":
      "لا يوجد ممثل مؤهل لهذا المقعد",
    "Le nom, l'adresse e-mail et les dates du mandat sont obligatoires.":
      "الاسم والبريد الإلكتروني وتواريخ العضوية مطلوبة.",
    "Renseigne une adresse e-mail valide.": "أدخل عنوان بريد إلكتروني صالحًا.",
    "La fin du mandat doit être postérieure ou égale à sa date de début.":
      "يجب أن يكون تاريخ انتهاء العضوية في يوم بدايتها أو بعده.",
    "Modifier un membre": "تعديل عضو",
    "Coordonnées, rôle et affectation d'un siège.":
      "معلومات الاتصال والدور وتعيين المقعد.",
    "Identité et rôle": "الهوية والدور",
    "Mandat et suppléance": "العضوية والبديل",
    "Nom complet *": "الاسم الكامل *",
    "Adresse e-mail *": "البريد الإلكتروني *",
    "Téléphone (facultatif)": "الهاتف (اختياري)",
    "Fonction au comité *": "الدور في اللجنة *",
    "Choisir un rôle": "اختر دورًا",
    "Informations complémentaires (facultatif)": "معلومات إضافية (اختياري)",
    "Siège au comité *": "مقعد اللجنة *",
    "Un siège ne peut avoir qu'un titulaire et un suppléant sur une même période. Si le titulaire est absent, le suppléant peut représenter le siège : cette règle est uniquement simulée dans l'onglet « Sièges et suppléances ».":
      "يمكن أن يكون للمقعد عضو أساسي وبديل واحد فقط خلال الفترة نفسها. إذا غاب الأساسي، يمكن للبديل تمثيل المقعد؛ وهذه القاعدة محاكاة فقط في علامة تبويب «المقاعد والبدلاء».",
    "Ajouter le membre": "إضافة العضو",
  },
}

// Notification labels are registered separately so they can be added without
// duplicating the legacy dictionary entries shared by other modules.
Object.assign(translations.en, {
  "L’exemple reste enregistré dans la boîte de réception du compte connecté.":
    "This example remains in the connected account’s inbox.",
  "Réunion modifiée": "Meeting updated",
  "Réunion annulée": "Meeting cancelled",
  "Proposition d'ordre du jour": "Agenda proposal",
  "Décision sur une proposition": "Proposal review",
  "Nouvelle action attribuée": "New action assigned",
  "Action réattribuée": "Action reassigned",
  "Échéance d'action modifiée": "Action deadline changed",
  "Rappel d'action": "Action reminder",
  "Action en retard": "Overdue action",
  Réunions: "Meetings",
  "Ordre du jour": "Agenda",
  Décisions: "Decisions",
  Actions: "Actions",
  "Procès-verbaux": "Minutes",
  "Notification interne": "Internal notification",
  "Voir l’élément associé": "View related item",
  "Cet élément n’est plus disponible ou votre compte n’y a plus accès.":
    "This item is no longer available or your account no longer has access.",
  "Les rappels sont vérifiés pendant que l’application est ouverte. Les événements métier sont conservés dans le magasin local de démonstration.":
    "Reminders are checked while the application is open. Business events are stored in the local demo store.",
  Convocation: "Invitation",
  Rappel: "Reminder",
  "Nouvelle proposition": "New proposal",
  "Proposition validée": "Proposal approved",
  "Proposition rejetée": "Proposal rejected",
  Décision: "Decision",
  Action: "Action",
  "Échéance prochaine": "Upcoming deadline",
  "Procès-verbal en attente de signature": "Minutes awaiting signature",
  "Correction du procès-verbal demandée": "Minutes correction requested",
  "Procès-verbal signé": "Minutes signed",
  "Procès-verbal disponible pour archivage": "Minutes ready for archiving",
})
Object.assign(translations.ar, {
  "L’exemple reste enregistré dans la boîte de réception du compte connecté.":
    "يبقى هذا المثال محفوظاً في صندوق وارد الحساب المتصل.",
  "Réunion modifiée": "تم تعديل الاجتماع",
  "Réunion annulée": "تم إلغاء الاجتماع",
  "Proposition d'ordre du jour": "اقتراح جدول الأعمال",
  "Décision sur une proposition": "مراجعة الاقتراح",
  "Nouvelle action attribuée": "تم إسناد إجراء جديد",
  "Action réattribuée": "تمت إعادة إسناد الإجراء",
  "Échéance d'action modifiée": "تم تعديل موعد الإجراء",
  "Rappel d'action": "تذكير بإجراء",
  "Action en retard": "إجراء متأخر",
  Réunions: "الاجتماعات",
  "Ordre du jour": "جدول الأعمال",
  Décisions: "القرارات",
  Actions: "الإجراءات",
  "Procès-verbaux": "محاضر الاجتماعات",
  "Notification interne": "إشعار داخلي",
  "Voir l’élément associé": "عرض العنصر المرتبط",
  "Cet élément n’est plus disponible ou votre compte n’y a plus accès.":
    "هذا العنصر غير متاح أو لم يعد حسابك مخولاً للوصول إليه.",
  "Les rappels sont vérifiés pendant que l’application est ouverte. Les événements métier sont conservés dans le magasin local de démonstration.":
    "يتم التحقق من التذكيرات أثناء بقاء التطبيق مفتوحاً. تُحفظ أحداث العمل في مخزن العرض المحلي.",
  Convocation: "دعوة",
  Rappel: "تذكير",
  "Nouvelle proposition": "اقتراح جديد",
  "Proposition validée": "تمت الموافقة على الاقتراح",
  "Proposition rejetée": "تم رفض الاقتراح",
  Décision: "قرار",
  Action: "إجراء",
  "Échéance prochaine": "موعد قريب",
  "Procès-verbal en attente de signature": "محضر بانتظار التوقيع",
  "Correction du procès-verbal demandée": "طُلب تصحيح المحضر",
  "Procès-verbal signé": "تم توقيع المحضر",
  "Procès-verbal disponible pour archivage": "المحضر جاهز للأرشفة",
})
Object.assign(translations.en, {
  "notification-message-convocation": "Meeting invitation:",
  "notification-message-reunion-modifiee": "Meeting information changed:",
  "notification-message-reunion-annulee": "Meeting cancelled:",
  "notification-message-rappel-reunion": "Upcoming meeting reminder:",
  "notification-message-proposition-agenda":
    "A new agenda proposal needs review:",
  "notification-message-revue-agenda": "Your agenda proposal was reviewed:",
  "notification-message-avis-decision": "A committee decision was published:",
  "notification-message-echeance-action": "An action was assigned or updated:",
  "notification-message-action-attribuee": "A new action was assigned to you:",
  "notification-message-action-reattribuee": "An action assignment changed:",
  "notification-message-action-echeance-modifiee":
    "An action deadline changed:",
  "notification-message-rappel-action": "An action deadline is approaching:",
  "notification-message-action-en-retard": "An unfinished action is overdue:",
  "notification-message-pv-signature": "Minutes were submitted for signature:",
  "notification-message-pv-correction": "The president requested a correction:",
  "notification-message-pv-signe": "Minutes were signed:",
  "notification-message-pv-archives": "Signed minutes are ready for archiving:",
})
Object.assign(translations.ar, {
  "notification-message-convocation": "دعوة اجتماع:",
  "notification-message-reunion-modifiee": "تم تعديل معلومات الاجتماع:",
  "notification-message-reunion-annulee": "تم إلغاء الاجتماع:",
  "notification-message-rappel-reunion": "تذكير باجتماع قادم:",
  "notification-message-proposition-agenda":
    "يوجد اقتراح جديد لجدول الأعمال للمراجعة:",
  "notification-message-revue-agenda": "تمت مراجعة اقتراحك لجدول الأعمال:",
  "notification-message-avis-decision": "تم نشر قرار اللجنة:",
  "notification-message-echeance-action": "تم إسناد إجراء أو تحديثه:",
  "notification-message-action-attribuee": "تم إسناد إجراء جديد إليك:",
  "notification-message-action-reattribuee": "تم تغيير المسؤول عن الإجراء:",
  "notification-message-action-echeance-modifiee": "تم تعديل موعد الإجراء:",
  "notification-message-rappel-action": "اقترب موعد الإجراء:",
  "notification-message-action-en-retard": "تجاوز إجراء غير مكتمل موعده:",
  "notification-message-pv-signature": "تم إرسال المحضر للتوقيع:",
  "notification-message-pv-correction": "طلب الرئيس تصحيح المحضر:",
  "notification-message-pv-signe": "تم توقيع المحضر:",
  "notification-message-pv-archives": "المحضر الموقع جاهز للأرشفة:",
})

Object.assign(translations.en, {
  "Journal d’audit": "Audit log",
  Comptes: "Accounts",
  Scrutins: "Ballots",
  "Procès-verbaux": "Minutes",
  Utilisateur: "User",
  Opération: "Operation",
  Module: "Module",
  Du: "From",
  Au: "To",
  "Date et heure": "Date and time",
  "Référence ou identifiant": "Reference or ID",
  "Aucun événement d’audit.": "No audit events.",
  Démonstration: "Demo",
  "Page {page} sur {total}": "Page {page} of {total}",
  Précédent: "Previous",
  Suivant: "Next",
  Planifier: "Schedule",
  Convoquer: "Send invitations",
  "Envoi d’un rappel de réunion": "Meeting reminder sent",
  "Envoi d’un rappel d’action": "Action reminder sent",
  Démarrer: "Start",
  Clôturer: "Close",
  Soumettre: "Submit",
  Signer: "Sign",
  "Informations et participants.": "Meeting details and participants.",
  "Annuler la réunion": "Cancel meeting",
  "Confirmer l’annulation de cette réunion ?": "Cancel this meeting?",
  "La réunion est annulée.": "The meeting has been cancelled.",
  "Réunion annulée": "Meeting cancelled",
  "La réunion {title} a été annulée.":
    "The meeting {title} has been cancelled.",
  "Seul le secrétaire peut annuler une réunion planifiée.":
    "Only the secretary can cancel a scheduled meeting.",
  "Une réunion annulée ne peut plus être modifiée.":
    "A cancelled meeting can no longer be changed.",
  "Ouvrir l’ordre du jour": "Open agenda",
  "Gérez les propositions depuis le module Ordre du jour.":
    "Manage proposals from the Agenda module.",
  "Utilisez les commandes de la réunion pour cette opération.":
    "Use the meeting controls for this operation.",
  "Retirer la proposition": "Withdraw proposal",
  "Confirmer le retrait de cette proposition ?": "Withdraw this proposal?",
  "Cette proposition ne peut pas être retirée.":
    "This proposal cannot be withdrawn.",
  "Cette modification de proposition n’est pas autorisée.":
    "This proposal change is not allowed.",
  "L’ordre du jour est verrouillé ou la réunion est inaccessible.":
    "The agenda is locked or the meeting is inaccessible.",
  "Les identifiants des propositions doivent être uniques.":
    "Proposal IDs must be unique.",
  "Indiquez un titre et un motif pour tout rejet.":
    "Enter a title and a reason for any rejection.",
  "La réunion et l’auteur d’une proposition sont immuables.":
    "A proposal’s meeting and author cannot change.",
  "Ce mandat ne couvre plus la date d’une réunion planifiée.":
    "This mandate no longer covers a scheduled meeting date.",
  "Une action figurant dans un PV signé ne peut pas être supprimée.":
    "An action recorded in signed minutes cannot be deleted.",
  "Représentants par siège": "Representatives by seat",
  "Le résultat d’un scrutin clôturé est définitif. Sans quorum, la décision reste en attente.":
    "Closed ballot results are final. Without quorum, the decision remains pending.",
  "Un nouveau scrutin doit être ouvert et sans vote.":
    "A new ballot must start open with no votes.",
  "Valider le document": "Approve document",
  "Le document a été validé.": "The document has been approved.",
  "Le document a été archivé.": "The document has been archived.",
  "La décision a été archivée.": "The decision has been archived.",
  "Ce document ne peut pas être archivé.": "This document cannot be archived.",
  "Ce document ne peut pas être modifié.": "This document cannot be changed.",
  "Seul l’archiviste peut archiver cet élément.":
    "Only the archivist can archive this item.",
  "Cet élément ne peut pas être archivé.": "This item cannot be archived.",
  "Seule une décision définitive d’une réunion clôturée peut être archivée.":
    "Only a final decision from a closed meeting can be archived.",
  "Seul un PV signé peut être archivé.": "Only signed minutes can be archived.",
  "Utilisez la commande d’archivage.": "Use the archive command.",
  "Instantané historique indisponible.": "Historical snapshot unavailable.",
  "Un PV soumis doit être retourné puis soumis à nouveau pour établir son instantané.":
    "Return and resubmit the minutes to record an official snapshot.",
  "Le dépôt doit ajouter une version numérotée et un fichier valide.":
    "Upload the next numbered version with a valid file.",
  "L’action doit avoir un titre, un statut et une priorité valides.":
    "The action needs a title, a valid status and a valid priority.",
})
Object.assign(translations.ar, {
  "Journal d’audit": "سجل التدقيق",
  Comptes: "الحسابات",
  Scrutins: "الاقتراعات",
  "Procès-verbaux": "المحاضر",
  Utilisateur: "المستخدم",
  Opération: "العملية",
  Module: "الوحدة",
  Du: "من",
  Au: "إلى",
  "Date et heure": "التاريخ والوقت",
  "Référence ou identifiant": "المرجع أو المعرّف",
  "Aucun événement d’audit.": "لا توجد أحداث تدقيق.",
  Démonstration: "عرض تجريبي",
  "Page {page} sur {total}": "صفحة {page} من {total}",
  Précédent: "السابق",
  Suivant: "التالي",
  Planifier: "جدولة",
  Convoquer: "إرسال الدعوات",
  "Envoi d’un rappel de réunion": "إرسال تذكير بالاجتماع",
  "Envoi d’un rappel d’action": "إرسال تذكير بالإجراء",
  Démarrer: "بدء",
  Clôturer: "إغلاق",
  Soumettre: "إرسال",
  Signer: "توقيع",
  "Informations et participants.": "معلومات الاجتماع والمشاركون.",
  "Annuler la réunion": "إلغاء الاجتماع",
  "Confirmer l’annulation de cette réunion ?":
    "هل تريد تأكيد إلغاء هذا الاجتماع؟",
  "La réunion est annulée.": "تم إلغاء الاجتماع.",
  "Réunion annulée": "اجتماع ملغى",
  "La réunion {title} a été annulée.": "تم إلغاء اجتماع {title}.",
  "Seul le secrétaire peut annuler une réunion planifiée.":
    "لا يمكن إلغاء اجتماع مجدول إلا للسكرتير.",
  "Une réunion annulée ne peut plus être modifiée.":
    "لا يمكن تعديل اجتماع ملغى.",
  "Ouvrir l’ordre du jour": "فتح جدول الأعمال",
  "Gérez les propositions depuis le module Ordre du jour.":
    "أدر الاقتراحات من وحدة جدول الأعمال.",
  "Utilisez les commandes de la réunion pour cette opération.":
    "استخدم أزرار الاجتماع لتنفيذ هذه العملية.",
  "Retirer la proposition": "سحب الاقتراح",
  "Confirmer le retrait de cette proposition ?":
    "هل تريد تأكيد سحب هذا الاقتراح؟",
  "Cette proposition ne peut pas être retirée.": "لا يمكن سحب هذا الاقتراح.",
  "Cette modification de proposition n’est pas autorisée.":
    "تعديل الاقتراح غير مسموح.",
  "L’ordre du jour est verrouillé ou la réunion est inaccessible.":
    "جدول الأعمال مقفل أو الاجتماع غير متاح.",
  "Les identifiants des propositions doivent être uniques.":
    "يجب أن تكون معرّفات الاقتراحات فريدة.",
  "Indiquez un titre et un motif pour tout rejet.":
    "أدخل عنوانًا وسببًا لكل رفض.",
  "La réunion et l’auteur d’une proposition sont immuables.":
    "لا يمكن تغيير اجتماع الاقتراح أو صاحبه.",
  "Ce mandat ne couvre plus la date d’une réunion planifiée.":
    "لم تعد مدة العضوية تشمل تاريخ اجتماع مجدول.",
  "Une action figurant dans un PV signé ne peut pas être supprimée.":
    "لا يمكن حذف إجراء مدرج في محضر موقّع.",
  "Représentants par siège": "الممثلون حسب المقعد",
  "Le résultat d’un scrutin clôturé est définitif. Sans quorum, la décision reste en attente.":
    "نتيجة الاقتراع المغلق نهائية. عند عدم اكتمال النصاب يظل القرار معلقًا.",
  "Un nouveau scrutin doit être ouvert et sans vote.":
    "يجب أن يبدأ الاقتراع الجديد مفتوحًا ومن دون أصوات.",
  "Valider le document": "اعتماد المستند",
  "Le document a été validé.": "تم اعتماد المستند.",
  "Le document a été archivé.": "تمت أرشفة المستند.",
  "La décision a été archivée.": "تمت أرشفة القرار.",
  "Ce document ne peut pas être archivé.": "لا يمكن أرشفة هذا المستند.",
  "Ce document ne peut pas être modifié.": "لا يمكن تعديل هذا المستند.",
  "Seul l’archiviste peut archiver cet élément.":
    "لا يمكن أرشفة هذا العنصر إلا لأمين الأرشيف.",
  "Cet élément ne peut pas être archivé.": "لا يمكن أرشفة هذا العنصر.",
  "Seule une décision définitive d’une réunion clôturée peut être archivée.":
    "لا يمكن أرشفة إلا قرار نهائي من اجتماع مغلق.",
  "Seul un PV signé peut être archivé.": "لا يمكن أرشفة محضر إلا بعد توقيعه.",
  "Utilisez la commande d’archivage.": "استخدم أمر الأرشفة.",
  "Instantané historique indisponible.": "النسخة التاريخية غير متاحة.",
  "Un PV soumis doit être retourné puis soumis à nouveau pour établir son instantané.":
    "أعِد المحضر ثم أرسله مجددًا لتسجيل نسخة رسمية.",
  "Le dépôt doit ajouter une version numérotée et un fichier valide.":
    "أرفق الإصدار بالتسلسل الرقمي التالي وبملف صالح.",
  "L’action doit avoir un titre, un statut et une priorité valides.":
    "يجب أن يتضمن الإجراء عنوانًا وحالة وأولوية صالحتين.",
})

Object.assign(translations.en, {
  "Point validé (facultatif)": "Approved agenda item (optional)",
  "Aucun point associé": "No linked agenda item",
  "Un mandat utilisé en séance est protégé.":
    "A mandate used in a session is protected.",
  "Changement de rôle": "Role changed",
  "Activation du compte": "Account activation",
  Réattribution: "Reassignment",
  "Modification de l’échéance": "Deadline changed",
  "Modification de la visibilité": "Visibility changed",
  "Bulletin mis à jour": "Ballot entry updated",
})
Object.assign(translations.ar, {
  "Point validé (facultatif)": "بند معتمد (اختياري)",
  "Aucun point associé": "لا يوجد بند مرتبط",
  "Un mandat utilisé en séance est protégé.":
    "الولاية المستخدمة في جلسة محمية.",
  "Changement de rôle": "تغيير الدور",
  "Activation du compte": "تفعيل الحساب",
  Réattribution: "إعادة الإسناد",
  "Modification de l’échéance": "تغيير الموعد النهائي",
  "Modification de la visibilité": "تغيير نطاق الرؤية",
  "Bulletin mis à jour": "تحديث ورقة الاقتراع",
})

Object.assign(translations.en, {
  "Aucun compte lié": "No linked account",
  "Aucun mandat à cette date.": "No mandate on this date.",
  "Aucun mandat enregistré.": "No recorded mandates.",
  "Aucun siège enregistré.": "No seats recorded.",
  "Ajouter un mandat": "Add mandate",
  "Ajouter un siège": "Add seat",
  "Chargement…": "Loading…",
  "Choisir un siège": "Select a seat",
  "Compte utilisateur lié": "Linked user account",
  "Coordonnées du membre dans l’annuaire.": "Member contact details.",
  "Coordonnées et premier mandat du membre.":
    "Member contact details and first mandate.",
  "Créez un siège avant d’ajouter un membre.":
    "Create a seat before adding a member.",
  "Fiche du membre": "Member record",
  "Filtrer par fonction": "Filter by function",
  "Filtrer par qualité": "Filter by capacity",
  "Filtrer par siège": "Filter by seat",
  "Historique des mandats": "Mandate history",
  "Le libellé doit être unique dans le comité.":
    "Seat labels must be unique within the committee.",
  "Le service du comité est momentanément indisponible.":
    "The committee service is temporarily unavailable.",
  "Libellé du siège *": "Seat label *",
  "Mandat ajouté.": "Mandate added.",
  "Mandat modifié.": "Mandate updated.",
  "Membre ajouté.": "Member added.",
  "Membre modifié.": "Member updated.",
  "Membre supprimé.": "Member deleted.",
  "Modifier le mandat": "Edit mandate",
  "Modifier le siège": "Edit seat",
  "Nom ou adresse e-mail": "Name or email address",
  "Occupation à la date du": "Occupancy on",
  "Opération en cours…": "Operation in progress…",
  "Premier mandat": "First mandate",
  "Référence de l’erreur": "Error reference",
  "Rôle d’accès": "Access role",
  "Sans mandat en cours": "No current mandate",
  "Siège créé.": "Seat created.",
  "Siège modifié.": "Seat updated.",
  "Sièges occupés": "Occupied seats",
  "Sièges vacants": "Vacant seats",
  "Statut du compte": "Account status",
  "Tous les sièges": "All seats",
  "Toutes les fonctions": "All functions",
  "Toutes les qualités": "All capacities",
  "Un siège peut accueillir un titulaire et un suppléant sur la même période.":
    "A seat can have one primary member and one alternate during the same period.",
  "Votre session a expiré. Reconnectez-vous pour poursuivre.":
    "Your session has expired. Sign in again to continue.",
  "{count} membre(s) affiché(s) sur {total}.":
    "{count} member(s) shown out of {total}.",
  "{name} et ses mandats seront supprimés si aucune donnée métier ni aucun compte ne les référence.":
    "{name} and their mandates will be deleted if no records or account reference them.",
  "Action non autorisée pour votre rôle.":
    "Your role does not allow this action.",
  "Cet email d'annuaire est déjà utilisé.":
    "This directory email is already in use.",
  "Ce libellé de siège est déjà utilisé.": "This seat label is already in use.",
  "Ce mandat est référencé par des données historiques et ne peut plus être modifié.":
    "This mandate is part of the historical record and can no longer be edited.",
  "Ce membre est référencé par des réunions, actions ou propositions et ne peut pas être supprimé.":
    "This member is linked to meetings, actions or proposals and cannot be deleted.",
  "Chevauchement de mandat interdit.": "Mandate periods overlap.",
  "Conflit d'unicité (email, siège ou mandat).":
    "A duplicate email, seat or mandate conflicts with an existing record.",
  "Données invalides.": "Invalid data.",
  "Impossible de supprimer un membre rattaché à un compte utilisateur.":
    "A member linked to a user account cannot be deleted.",
  "La date de fin ne peut pas être antérieure à la date de début.":
    "The end date must be on or after the start date.",
  "Origine de la requête non autorisée.": "Request origin is not allowed.",
  "Ressource introuvable.": "Resource not found.",
  "Siège introuvable.": "Seat not found.",
})

Object.assign(translations.ar, {
  "Aucun compte lié": "لا يوجد حساب مرتبط",
  "Aucun mandat à cette date.": "لا توجد ولاية في هذا التاريخ.",
  "Aucun mandat enregistré.": "لا توجد ولايات مسجلة.",
  "Aucun siège enregistré.": "لا توجد مقاعد مسجلة.",
  "Ajouter un mandat": "إضافة ولاية",
  "Ajouter un siège": "إضافة مقعد",
  "Chargement…": "جارٍ التحميل…",
  "Choisir un siège": "اختر مقعدًا",
  "Compte utilisateur lié": "حساب المستخدم المرتبط",
  "Coordonnées du membre dans l’annuaire.": "بيانات الاتصال بالعضو في الدليل.",
  "Coordonnées et premier mandat du membre.":
    "بيانات الاتصال والولاية الأولى للعضو.",
  "Créez un siège avant d’ajouter un membre.": "أنشئ مقعدًا قبل إضافة عضو.",
  "Fiche du membre": "ملف العضو",
  "Filtrer par fonction": "التصفية حسب الوظيفة",
  "Filtrer par qualité": "التصفية حسب الصفة",
  "Filtrer par siège": "التصفية حسب المقعد",
  "Historique des mandats": "سجل الولايات",
  "Le libellé doit être unique dans le comité.":
    "يجب أن يكون اسم المقعد فريدًا في اللجنة.",
  "Le service du comité est momentanément indisponible.":
    "خدمة اللجنة غير متاحة مؤقتًا.",
  "Libellé du siège *": "اسم المقعد *",
  "Mandat ajouté.": "تمت إضافة الولاية.",
  "Mandat modifié.": "تم تعديل الولاية.",
  "Membre ajouté.": "تمت إضافة العضو.",
  "Membre modifié.": "تم تعديل العضو.",
  "Membre supprimé.": "تم حذف العضو.",
  "Modifier le mandat": "تعديل الولاية",
  "Modifier le siège": "تعديل المقعد",
  "Nom ou adresse e-mail": "الاسم أو البريد الإلكتروني",
  "Occupation à la date du": "الإشغال بتاريخ",
  "Opération en cours…": "العملية قيد التنفيذ…",
  "Premier mandat": "الولاية الأولى",
  "Référence de l’erreur": "مرجع الخطأ",
  "Rôle d’accès": "دور الوصول",
  "Sans mandat en cours": "لا توجد ولاية سارية",
  "Siège créé.": "تم إنشاء المقعد.",
  "Siège modifié.": "تم تعديل المقعد.",
  "Sièges occupés": "المقاعد المشغولة",
  "Sièges vacants": "المقاعد الشاغرة",
  "Statut du compte": "حالة الحساب",
  "Tous les sièges": "كل المقاعد",
  "Toutes les fonctions": "كل الوظائف",
  "Toutes les qualités": "كل الصفات",
  "Un siège peut accueillir un titulaire et un suppléant sur la même période.":
    "يمكن أن يشغل المقعد عضو أصيل وعضو بديل خلال الفترة نفسها.",
  "Votre session a expiré. Reconnectez-vous pour poursuivre.":
    "انتهت جلستك. سجّل الدخول مجددًا للمتابعة.",
  "{count} membre(s) affiché(s) sur {total}.":
    "عرض {count} من أصل {total} عضوًا.",
  "{name} et ses mandats seront supprimés si aucune donnée métier ni aucun compte ne les référence.":
    "سيتم حذف {name} وولاياته إذا لم تكن مرتبطة بأي سجل أو حساب.",
  "Action non autorisée pour votre rôle.": "دورك لا يسمح بهذا الإجراء.",
  "Cet email d'annuaire est déjà utilisé.":
    "عنوان البريد الإلكتروني هذا مستخدم مسبقًا في الدليل.",
  "Ce libellé de siège est déjà utilisé.": "اسم المقعد هذا مستخدم مسبقًا.",
  "Ce mandat est référencé par des données historiques et ne peut plus être modifié.":
    "هذه الولاية مرتبطة بسجلات تاريخية ولم يعد تعديلها ممكنًا.",
  "Ce membre est référencé par des réunions, actions ou propositions et ne peut pas être supprimé.":
    "هذا العضو مرتبط باجتماعات أو إجراءات أو اقتراحات ولا يمكن حذفه.",
  "Chevauchement de mandat interdit.": "فترات الولايات متداخلة.",
  "Conflit d'unicité (email, siège ou mandat).":
    "يوجد تعارض مع بريد إلكتروني أو مقعد أو ولاية موجودة.",
  "Données invalides.": "بيانات غير صالحة.",
  "Impossible de supprimer un membre rattaché à un compte utilisateur.":
    "لا يمكن حذف عضو مرتبط بحساب مستخدم.",
  "La date de fin ne peut pas être antérieure à la date de début.":
    "يجب أن يكون تاريخ الانتهاء بعد تاريخ البدء أو مساويًا له.",
  "Origine de la requête non autorisée.": "مصدر الطلب غير مسموح به.",
  "Ressource introuvable.": "المورد غير موجود.",
  "Siège introuvable.": "المقعد غير موجود.",
})

Object.assign(translations.en, {
  Administration: "Administration",
  Prénom: "First name",
  Nom: "Last name",
  Rôle: "Role",
  "Comptes et rôles": "Accounts and roles",
  "Comptes ({count})": "Accounts ({count})",
  "Gérez les comptes, leurs rôles et leur accès au comité.":
    "Manage accounts, their roles and access to the committee.",
  Actif: "Active",
  Désactivé: "Disabled",
  Activer: "Activate",
  Désactiver: "Deactivate",
  "Activer {email}": "Activate {email}",
  "Désactiver {email}": "Deactivate {email}",
  "Aucun compte à afficher.": "No accounts to display.",
  "Modifier le compte": "Edit account",
  "Ajouter un compte": "Add account",
  "Désactiver le compte ?": "Deactivate this account?",
  "Réactiver le compte ?": "Reactivate this account?",
  "Les sessions de ce compte seront révoquées.":
    "This account’s sessions will be revoked.",
  "Le compte pourra ouvrir une nouvelle session.":
    "The account will be able to sign in again.",
  "Compte créé.": "Account created.",
  "Compte modifié.": "Account updated.",
  "Compte désactivé.": "Account deactivated.",
  "Compte réactivé.": "Account reactivated.",
  "Renseignez le prénom et le nom.": "Enter the first and last name.",
  "Ce rôle exige un membre associé.": "This role requires a linked member.",
  "Mot de passe initial": "Initial password",
  "Au moins 8 caractères hors espaces périphériques.":
    "At least 8 characters after removing leading and trailing spaces.",
  "Le mot de passe doit avoir au moins 8 caractères hors espaces périphériques et au plus 1 024 octets.":
    "The password must have at least 8 characters after trimming and be at most 1,024 bytes.",
  "Aucune modification à enregistrer.": "No changes to save.",
  "Cette modification révoquera vos sessions. Vous devrez vous reconnecter.":
    "This change will revoke your sessions. You will need to sign in again.",
  "Membre associé (facultatif)": "Linked member (optional)",
  "Aucun membre associé": "No linked member",
  "Choisir un membre": "Select a member",
  "Vos informations complémentaires sont disponibles à chaque connexion.":
    "Your additional information is available whenever you sign in.",
  "Enseignant-chercheur": "Lecturer and researcher",
  "Nom du département": "Department name",
  "Le service est momentanément indisponible.":
    "The service is temporarily unavailable.",
  "Réessayez dans {seconds} s.": "Try again in {seconds} seconds.",
  "Cet e-mail est déjà utilisé.": "This email is already in use.",
  "Ce membre est déjà rattaché à un compte.":
    "This member is already linked to an account.",
  "Au moins un administrateur actif doit subsister.":
    "At least one administrator must remain active.",
  "Compte introuvable.": "Account not found.",
  "Membre introuvable.": "Member not found.",
  "Service momentanément saturé.": "The service is temporarily busy.",
  "Réponse inattendue du service.": "Unexpected service response.",
  "Corps JSON mal formé.": "Invalid JSON body.",
  "Corps de requête trop volumineux.": "The request body is too large.",
  "Content-Type attendu : application/json.":
    "Expected Content-Type: application/json.",
})

Object.assign(translations.ar, {
  Administration: "الإدارة",
  Administrateur: "مسؤول",
  Prénom: "الاسم الأول",
  Nom: "اسم العائلة",
  Rôle: "الدور",
  "Numéro de téléphone": "رقم الهاتف",
  "Comptes et rôles": "الحسابات والأدوار",
  "Comptes ({count})": "الحسابات ({count})",
  "Gérez les comptes, leurs rôles et leur accès au comité.":
    "أدر الحسابات وأدوارها ووصولها إلى اللجنة.",
  Actif: "نشط",
  Désactivé: "معطّل",
  Activer: "تفعيل",
  Désactiver: "تعطيل",
  "Activer {email}": "تفعيل {email}",
  "Désactiver {email}": "تعطيل {email}",
  "Aucun compte à afficher.": "لا توجد حسابات لعرضها.",
  "Modifier le compte": "تعديل الحساب",
  "Ajouter un compte": "إضافة حساب",
  "Désactiver le compte ?": "هل تريد تعطيل الحساب؟",
  "Réactiver le compte ?": "هل تريد إعادة تفعيل الحساب؟",
  "Les sessions de ce compte seront révoquées.": "سيتم إلغاء جلسات هذا الحساب.",
  "Le compte pourra ouvrir une nouvelle session.":
    "سيتمكن الحساب من تسجيل الدخول مجددًا.",
  "Compte créé.": "تم إنشاء الحساب.",
  "Compte modifié.": "تم تعديل الحساب.",
  "Compte désactivé.": "تم تعطيل الحساب.",
  "Compte réactivé.": "تمت إعادة تفعيل الحساب.",
  "Renseignez le prénom et le nom.": "أدخل الاسم الأول واسم العائلة.",
  "Ce rôle exige un membre associé.": "يتطلب هذا الدور عضوًا مرتبطًا.",
  "Mot de passe initial": "كلمة المرور الأولية",
  "Au moins 8 caractères hors espaces périphériques.":
    "ثمانية أحرف على الأقل بعد استبعاد المسافات في البداية والنهاية.",
  "Le mot de passe doit avoir au moins 8 caractères hors espaces périphériques et au plus 1 024 octets.":
    "يجب أن تتكون كلمة المرور من 8 أحرف على الأقل بعد إزالة المسافات الطرفية وألا تتجاوز 1024 بايت.",
  "Aucune modification à enregistrer.": "لا توجد تغييرات للحفظ.",
  "Cette modification révoquera vos sessions. Vous devrez vous reconnecter.":
    "سيؤدي هذا التغيير إلى إلغاء جلساتك. ستحتاج إلى تسجيل الدخول مجددًا.",
  "Membre associé (facultatif)": "العضو المرتبط (اختياري)",
  "Aucun membre associé": "لا يوجد عضو مرتبط",
  "Choisir un membre": "اختر عضوًا",
  "Vos informations complémentaires sont disponibles à chaque connexion.":
    "تتوفر معلوماتك الإضافية عند كل تسجيل دخول.",
  "Enseignant-chercheur": "أستاذ باحث",
  "Nom du département": "اسم القسم",
  "Le service est momentanément indisponible.": "الخدمة غير متاحة مؤقتًا.",
  "Réessayez dans {seconds} s.": "حاول مرة أخرى بعد {seconds} ثانية.",
  "Cet e-mail est déjà utilisé.": "هذا البريد الإلكتروني مستخدم بالفعل.",
  "Ce membre est déjà rattaché à un compte.": "هذا العضو مرتبط بحساب بالفعل.",
  "Au moins un administrateur actif doit subsister.":
    "يجب أن يبقى مسؤول واحد على الأقل نشطًا.",
  "Compte introuvable.": "الحساب غير موجود.",
  "Membre introuvable.": "العضو غير موجود.",
  "Service momentanément saturé.": "الخدمة مشغولة مؤقتًا.",
  "Réponse inattendue du service.": "استجابة غير متوقعة من الخدمة.",
  "Corps JSON mal formé.": "محتوى JSON غير صالح.",
  "Corps de requête trop volumineux.": "محتوى الطلب كبير جدًا.",
  "Content-Type attendu : application/json.":
    "نوع المحتوى المتوقع هو application/json.",
})

Object.assign(translations.en, {
  "Seules les réunions planifiées peuvent être modifiées.":
    "Only scheduled meetings can be edited.",
  "Choisissez la date de la réunion pour afficher les membres éligibles.":
    "Select the meeting date to see eligible members.",
  "Mandat hors période": "Mandate outside the meeting date",
  "Réunion planifiée.": "Meeting scheduled.",
  "Réunion modifiée.": "Meeting updated.",
  "Présences enregistrées.": "Attendance saved.",
  "Le démarrage exige au moins un participant et un point validé.":
    "At least one participant and one approved item are required to start.",
  "Représente le siège": "Represents the seat",
  "La rédaction et la signature du PV de cette réunion nécessitent le module PV connecté.":
    "Drafting and signing minutes for this meeting require the connected minutes module.",
  "Détails de la réunion": "Meeting details",
  "Ordre du jour mis à jour.": "Agenda updated.",
  "Convocations et avis des réunions": "Meeting invitations and notices",
  "Aucun avis de réunion.": "No meeting notices.",
  "Boîte de réception de démonstration": "Demo inbox",
  "Journal de démonstration. Les événements des réunions réelles sont enregistrés côté serveur.":
    "Demo log. Real meeting events are recorded on the server.",
  "Agenda de démonstration": "Demo agenda",
  "Ouvrir les réunions": "Open meetings",
  "Le lien concerne une réunion de démonstration sans équivalent dans la base.":
    "This link points to a demo meeting with no matching database record.",
  "Aucun participant ne dispose d'un compte utilisateur actif à convoquer.":
    "None of the participants has an active account to invite.",
  "Aucun participant ne dispose d’un compte actif pour recevoir le rappel.":
    "None of the participants has an active account to receive the reminder.",
  "Un rappel ne peut être envoyé que pour une réunion planifiée.":
    "A reminder can be sent only for a scheduled meeting.",
  "Le rappel est réservé aux actions non terminées dont l’échéance n’est pas dépassée.":
    "Reminders can be sent only for unfinished actions that are not overdue.",
  "Le responsable de l’action ne dispose pas d’un compte actif pour recevoir le rappel.":
    "The action’s assignee does not have an active account to receive the reminder.",
  "Impossible de démarrer une réunion sans participant.":
    "A meeting cannot start without a participant.",
  "Impossible de démarrer une réunion sans au moins un point d'ordre du jour approuvé.":
    "A meeting cannot start without an approved agenda item.",
  "Impossible de clôturer la séance tant qu'un scrutin lié est encore ouvert.":
    "The meeting cannot be closed while a related ballot is open.",
  "Un ou plusieurs participants n'appartiennent pas à cette réunion.":
    "One or more participants do not belong to this meeting.",
  "Un ou plusieurs membres sont introuvables.":
    "One or more members could not be found.",
  "Les présences ne peuvent être renseignées que pendant une séance IN_PROGRESS.":
    "Attendance can be recorded only while the meeting is in progress.",
  "La liste des participants est figée après la sortie du statut PLANNED.":
    "The participant list is locked once the meeting leaves its scheduled state.",
  "Les convocations ne peuvent être envoyées que pour une réunion PLANNED.":
    "Invitations can be sent only for a scheduled meeting.",
  "Seule une réunion au statut PLANNED peut être annulée.":
    "Only scheduled meetings can be cancelled.",
  "Seule une réunion au statut PLANNED peut être démarrée.":
    "Only scheduled meetings can be started.",
  "Seule une réunion au statut IN_PROGRESS peut être clôturée.":
    "Only an in-progress meeting can be closed.",
  "Aucun mandat valide à la date de la réunion pour {names}.":
    "No valid mandate on the meeting date for {names}.",
})

Object.assign(translations.ar, {
  "Seules les réunions planifiées peuvent être modifiées.":
    "يمكن تعديل الاجتماعات المجدولة فقط.",
  "Choisissez la date de la réunion pour afficher les membres éligibles.":
    "اختر تاريخ الاجتماع لعرض الأعضاء المؤهلين.",
  "Mandat hors période": "الولاية خارج فترة الاجتماع",
  "Réunion planifiée.": "تمت جدولة الاجتماع.",
  "Réunion modifiée.": "تم تعديل الاجتماع.",
  "Présences enregistrées.": "تم تسجيل الحضور.",
  "Le démarrage exige au moins un participant et un point validé.":
    "يتطلب البدء مشاركًا واحدًا وبندًا معتمدًا واحدًا على الأقل.",
  "Représente le siège": "يمثل المقعد",
  "La rédaction et la signature du PV de cette réunion nécessitent le module PV connecté.":
    "تتطلب صياغة محضر هذا الاجتماع وتوقيعه ربط وحدة المحاضر.",
  "Détails de la réunion": "تفاصيل الاجتماع",
  "Ordre du jour mis à jour.": "تم تحديث جدول الأعمال.",
  "Convocations et avis des réunions": "دعوات الاجتماعات وإشعاراتها",
  "Aucun avis de réunion.": "لا توجد إشعارات اجتماعات.",
  "Boîte de réception de démonstration": "صندوق الوارد التجريبي",
  "Journal de démonstration. Les événements des réunions réelles sont enregistrés côté serveur.":
    "سجل تجريبي. تُسجل أحداث الاجتماعات الفعلية على الخادم.",
  "Agenda de démonstration": "جدول الأعمال التجريبي",
  "Ouvrir les réunions": "فتح الاجتماعات",
  "Le lien concerne une réunion de démonstration sans équivalent dans la base.":
    "يشير الرابط إلى اجتماع تجريبي لا سجل مطابق له في قاعدة البيانات.",
  "Aucun participant ne dispose d'un compte utilisateur actif à convoquer.":
    "لا يملك أي مشارك حسابًا نشطًا يمكن دعوته.",
  "Aucun participant ne dispose d’un compte actif pour recevoir le rappel.":
    "لا يملك أي مشارك حسابًا نشطًا لتلقي التذكير.",
  "Un rappel ne peut être envoyé que pour une réunion planifiée.":
    "يمكن إرسال تذكير فقط لاجتماع مجدول.",
  "Le rappel est réservé aux actions non terminées dont l’échéance n’est pas dépassée.":
    "يمكن إرسال التذكير فقط للإجراءات غير المكتملة التي لم يتجاوز موعدها.",
  "Le responsable de l’action ne dispose pas d’un compte actif pour recevoir le rappel.":
    "لا يملك المسؤول عن الإجراء حسابًا نشطًا لتلقي التذكير.",
  "Impossible de démarrer une réunion sans participant.":
    "لا يمكن بدء اجتماع دون مشاركين.",
  "Impossible de démarrer une réunion sans au moins un point d'ordre du jour approuvé.":
    "لا يمكن بدء اجتماع دون بند معتمد في جدول الأعمال.",
  "Impossible de clôturer la séance tant qu'un scrutin lié est encore ouvert.":
    "لا يمكن إغلاق الاجتماع ما دام اقتراع مرتبط به مفتوحًا.",
  "Un ou plusieurs participants n'appartiennent pas à cette réunion.":
    "مشارك واحد أو أكثر لا ينتمي إلى هذا الاجتماع.",
  "Un ou plusieurs membres sont introuvables.":
    "تعذّر العثور على عضو واحد أو أكثر.",
  "Les présences ne peuvent être renseignées que pendant une séance IN_PROGRESS.":
    "يمكن تسجيل الحضور فقط أثناء انعقاد الاجتماع.",
  "La liste des participants est figée après la sortie du statut PLANNED.":
    "تُقفل قائمة المشاركين بعد مغادرة حالة الجدولة.",
  "Les convocations ne peuvent être envoyées que pour une réunion PLANNED.":
    "يمكن إرسال الدعوات فقط لاجتماع مجدول.",
  "Seule une réunion au statut PLANNED peut être annulée.":
    "يمكن إلغاء الاجتماعات المجدولة فقط.",
  "Seule une réunion au statut PLANNED peut être démarrée.":
    "يمكن بدء الاجتماعات المجدولة فقط.",
  "Seule une réunion au statut IN_PROGRESS peut être clôturée.":
    "يمكن إغلاق اجتماع جارٍ فقط.",
  "Aucun mandat valide à la date de la réunion pour {names}.":
    "لا توجد ولاية سارية في تاريخ الاجتماع للأعضاء التاليين {names}.",
})

Object.assign(translations.en, {
  "Avis d’ordre du jour": "Agenda notices",
  "Aucun avis d’ordre du jour.": "No agenda notices.",
  "Voir la proposition": "View proposal",
  "Choisir une réunion": "Select a meeting",
  "Réunions précédentes": "Previous meetings",
  "Réunions suivantes": "Next meetings",
  "Aucune réunion accessible.": "No accessible meetings.",
  "Ce lien d’ordre du jour est invalide.": "This agenda link is invalid.",
  "Le retrait est bloqué par une référence métier.":
    "This proposal is referenced and cannot be withdrawn.",
  "Le dépôt de pièces jointes nécessite le service de fichiers.":
    "Uploading attachments requires the file service.",
  "Le téléchargement nécessite le service de fichiers.":
    "Downloading attachments requires the file service.",
  "La modification du contenu conserve le statut rejeté.":
    "Editing the content leaves the proposal rejected.",
  "Le titre est obligatoire.": "A title is required.",
  "Réunion introuvable": "Meeting not found",
  "Point d'ordre du jour introuvable": "Agenda item not found",
  "Cette proposition a déjà fait l'objet d'une décision":
    "This proposal has already been reviewed.",
})

Object.assign(translations.ar, {
  "Avis d’ordre du jour": "إشعارات جدول الأعمال",
  "Aucun avis d’ordre du jour.": "لا توجد إشعارات لجدول الأعمال.",
  "Voir la proposition": "عرض المقترح",
  "Choisir une réunion": "اختر اجتماعًا",
  "Réunions précédentes": "الاجتماعات السابقة",
  "Réunions suivantes": "الاجتماعات التالية",
  "Aucune réunion accessible.": "لا توجد اجتماعات متاحة.",
  "Ce lien d’ordre du jour est invalide.": "رابط جدول الأعمال غير صالح.",
  "Le retrait est bloqué par une référence métier.":
    "لا يمكن سحب المقترح لارتباطه ببيانات أخرى.",
  "Le dépôt de pièces jointes nécessite le service de fichiers.":
    "يتطلب رفع المرفقات خدمة الملفات.",
  "Le téléchargement nécessite le service de fichiers.":
    "يتطلب تنزيل المرفقات خدمة الملفات.",
  "La modification du contenu conserve le statut rejeté.":
    "يبقى المقترح مرفوضًا بعد تعديل محتواه.",
  "Le titre est obligatoire.": "العنوان مطلوب.",
  "Réunion introuvable": "الاجتماع غير موجود",
  "Point d'ordre du jour introuvable": "بند جدول الأعمال غير موجود",
  "Cette proposition a déjà fait l'objet d'une décision":
    "تمت مراجعة هذا المقترح من قبل.",
})

Object.assign(translations.en, {
  "La référence, la date et le statut initial sont attribués par le serveur.":
    "The server assigns the reference, date and initial status.",
  "Aucune réunion en cours.": "No meeting is in progress.",
  "Une décision ne peut être créée que pendant une réunion en cours":
    "A decision can only be created during a meeting in progress.",
  "Le point d'ordre du jour doit être validé.":
    "The agenda item must be approved.",
  "Consultez les décisions du comité et suivez les actions.":
    "View committee decisions and track actions.",
  "Actions de suivi de démonstration": "Demo follow-up actions",
  "Délibération, provenance et résultat du scrutin.":
    "Deliberation, source and ballot result.",
  "Reprise historique": "Historical import",
  "Voir le point d’ordre du jour": "View agenda item",
  "Sans quorum, la décision reste en attente et aucun second scrutin ne peut être ouvert.":
    "Without quorum, the decision stays pending and another ballot cannot be opened.",
  "Aucun scrutin associé.": "No associated ballot.",
  "Scrutin mis à jour.": "Ballot updated.",
  "Actualiser le scrutin": "Refresh ballot",
  "Retirer mon vote": "Withdraw my vote",
  "Résultat définitif": "Final result",
  "Les décomptes sont disponibles après la clôture du scrutin.":
    "Vote totals are available once the ballot is closed.",
  "Les voix Pour ne dépassent pas le seuil de majorité requis ({percent} % des suffrages exprimés).":
    "Votes for do not exceed the required majority threshold ({percent}% of votes cast for or against).",
  "Détail des sièges indisponible.": "Seat details are unavailable.",
  "Les présences se modifient dans les détails de la réunion. Actualisez le scrutin pour revoir les représentants.":
    "Update attendance in the meeting details. Refresh the ballot to see the current representatives.",
  "Autre valeur": "Custom value",
  "Choisissez une décision en attente dans une réunion en cours.":
    "Choose a pending decision from a meeting in progress.",
  "Aucune décision disponible pour un nouveau scrutin.":
    "No decision is available for a new ballot.",
  "Un seul scrutin peut être ouvert pour chaque décision.":
    "Each decision can have only one ballot.",
  "Le résultat sera calculé à partir des présences et des votes enregistrés. La clôture est définitive.":
    "The result will be calculated from recorded attendance and votes. Closing the ballot is final.",
  "Le vote est réservé aux membres présents qui représentent leur siège.":
    "Only present members representing their seat can vote.",
  "Voir dans Votes et résultats": "View in Votes and results",
  "Choisir une décision à soumettre au vote": "Select a decision for a vote",
  "Voir le scrutin": "View ballot",
  "Aucun scrutin trouvé.": "No ballots found.",
  "Sièges requis pour le quorum": "Seats required for quorum",
  "Consulter les décisions": "View decisions",
  "L’archivage des décisions dépend du service Archives.":
    "Decision archiving requires the Archives service.",
  "Aucun avis de décision.": "No decision notices.",
  "Décision introuvable": "Decision not found",
  "Scrutin introuvable": "Ballot not found",
  "Votes déposés": "Votes cast",
  "Votes non déposés": "Votes not cast",
  "Aucun siège représenté.": "No seats represented.",
  "Aucun vote": "No vote",
  "Mon vote": "My vote",
  "Seuil de quorum (%)": "Quorum threshold (%)",
  "Seuil de majorité (%)": "Majority threshold (%)",
  "Confirmer la clôture du scrutin ?": "Close this ballot?",
  "Enregistrer les seuils": "Save thresholds",
})

Object.assign(translations.ar, {
  "La référence, la date et le statut initial sont attribués par le serveur.":
    "يعيّن الخادم المرجع والتاريخ والحالة الأولية.",
  "Aucune réunion en cours.": "لا يوجد اجتماع جارٍ.",
  "Une décision ne peut être créée que pendant une réunion en cours":
    "لا يمكن إنشاء قرار إلا أثناء اجتماع جارٍ.",
  "Le point d'ordre du jour doit être validé.": "يجب اعتماد بند جدول الأعمال.",
  "Consultez les décisions du comité et suivez les actions.":
    "اطّلع على قرارات اللجنة وتابع الإجراءات.",
  "Actions de suivi de démonstration": "إجراءات المتابعة التجريبية",
  "Délibération, provenance et résultat du scrutin.":
    "المداولة والمصدر ونتيجة الاقتراع.",
  "Reprise historique": "استيراد تاريخي",
  "Voir le point d’ordre du jour": "عرض بند جدول الأعمال",
  "Sans quorum, la décision reste en attente et aucun second scrutin ne peut être ouvert.":
    "عند عدم اكتمال النصاب يبقى القرار معلقًا ولا يمكن فتح اقتراع آخر.",
  "Aucun scrutin associé.": "لا يوجد اقتراع مرتبط.",
  "Scrutin mis à jour.": "تم تحديث الاقتراع.",
  "Actualiser le scrutin": "تحديث الاقتراع",
  "Retirer mon vote": "سحب صوتي",
  "Résultat définitif": "النتيجة النهائية",
  "Les décomptes sont disponibles après la clôture du scrutin.":
    "تتوفر أعداد الأصوات بعد إغلاق الاقتراع.",
  "Les voix Pour ne dépassent pas le seuil de majorité requis ({percent} % des suffrages exprimés).":
    "لا تتجاوز الأصوات المؤيدة حد الأغلبية المطلوب ({percent}٪ من الأصوات المؤيدة والمعارضة).",
  "Détail des sièges indisponible.": "تفاصيل المقاعد غير متاحة.",
  "Les présences se modifient dans les détails de la réunion. Actualisez le scrutin pour revoir les représentants.":
    "عدّل الحضور في تفاصيل الاجتماع ثم حدّث الاقتراع لعرض الممثلين الحاليين.",
  "Autre valeur": "قيمة أخرى",
  "Choisissez une décision en attente dans une réunion en cours.":
    "اختر قرارًا قيد الانتظار من اجتماع جارٍ.",
  "Aucune décision disponible pour un nouveau scrutin.":
    "لا يوجد قرار متاح لاقتراع جديد.",
  "Un seul scrutin peut être ouvert pour chaque décision.":
    "يمكن فتح اقتراع واحد فقط لكل قرار.",
  "Le résultat sera calculé à partir des présences et des votes enregistrés. La clôture est définitive.":
    "ستُحسب النتيجة بناءً على الحضور والأصوات المسجلة. إغلاق الاقتراع نهائي.",
  "Le vote est réservé aux membres présents qui représentent leur siège.":
    "يقتصر التصويت على الأعضاء الحاضرين الذين يمثلون مقاعدهم.",
  "Voir dans Votes et résultats": "عرض في التصويت والنتائج",
  "Choisir une décision à soumettre au vote": "اختر قرارًا للتصويت عليه",
  "Voir le scrutin": "عرض الاقتراع",
  "Aucun scrutin trouvé.": "لم يتم العثور على اقتراعات.",
  "Sièges requis pour le quorum": "المقاعد المطلوبة لاكتمال النصاب",
  "Consulter les décisions": "عرض القرارات",
  "L’archivage des décisions dépend du service Archives.":
    "تتطلب أرشفة القرارات خدمة الأرشيف.",
  "Aucun avis de décision.": "لا توجد إشعارات بالقرارات.",
  "Décision introuvable": "القرار غير موجود",
  "Scrutin introuvable": "الاقتراع غير موجود",
  "Votes déposés": "الأصوات المدلى بها",
  "Votes non déposés": "الأصوات التي لم يُدلَ بها",
  "Aucun siège représenté.": "لا توجد مقاعد ممثلة.",
  "Aucun vote": "لا يوجد صوت",
  "Mon vote": "صوتي",
  "Seuil de quorum (%)": "نسبة النصاب (%)",
  "Seuil de majorité (%)": "نسبة الأغلبية (%)",
  "Confirmer la clôture du scrutin ?": "هل تريد إغلاق الاقتراع؟",
  "Enregistrer les seuils": "حفظ النسب",
})

Object.assign(translations.en, {
  "Renseignez les informations du document et son périmètre d’accès.":
    "Enter the document details and choose who can read it.",
  "Cette visibilité retire le document de la bibliothèque du secrétaire.":
    "With this visibility, the document is removed from the secretary's library.",
  "Document enregistré. Cette visibilité ne permet plus sa consultation dans votre bibliothèque.":
    "Document saved. With this visibility, it is no longer available in your library.",
  "Le document a été modifié.": "Document updated.",
  "Le document a été ajouté.": "Document added.",
  "Une version historique sans fichier ne peut pas être téléchargée.":
    "Historical versions without a file cannot be downloaded.",
  "Aucune version de fichier.": "No file versions.",
  "Fichier indisponible": "File unavailable",
  "Fichier (facultatif)": "File (optional)",
  "Version enregistrée.": "Version saved.",
  "Procès-verbal signé (simulation)": "Signed minutes (simulation)",
  "Ajouter une pièce jointe": "Add attachment",
  "Pièce jointe": "Attachment",
  "Avis personnels": "Personal notices",
  "Aucun avis personnel.": "No personal notices.",
  "Réunions, ordre du jour et décisions": "Meetings, agenda and decisions",
  "Activité du comité": "Committee activity",
  "membres avec mandat en cours": "members with an active mandate",
})

Object.assign(translations.ar, {
  "Renseignez les informations du document et son périmètre d’accès.":
    "أدخل معلومات المستند وحدد من يمكنه قراءته.",
  "Cette visibilité retire le document de la bibliothèque du secrétaire.":
    "يؤدي خيار الرؤية هذا إلى إزالة المستند من مكتبة السكرتير.",
  "Document enregistré. Cette visibilité ne permet plus sa consultation dans votre bibliothèque.":
    "تم حفظ المستند. لا يمكن عرضه في مكتبتك وفقًا لخيار الرؤية هذا.",
  "Le document a été modifié.": "تم تعديل المستند.",
  "Le document a été ajouté.": "تمت إضافة المستند.",
  "Une version historique sans fichier ne peut pas être téléchargée.":
    "لا يمكن تنزيل نسخة تاريخية بلا ملف.",
  "Aucune version de fichier.": "لا توجد إصدارات للملف.",
  "Fichier indisponible": "الملف غير متاح",
  "Fichier (facultatif)": "ملف (اختياري)",
  "Version enregistrée.": "تم حفظ الإصدار.",
  "Procès-verbal signé (simulation)": "محضر موقّع (محاكاة)",
  "Ajouter une pièce jointe": "إضافة مرفق",
  "Pièce jointe": "مرفق",
  "Avis personnels": "الإشعارات الشخصية",
  "Aucun avis personnel.": "لا توجد إشعارات شخصية.",
  "Réunions, ordre du jour et décisions": "الاجتماعات وجدول الأعمال والقرارات",
  "Activité du comité": "نشاط اللجنة",
  "membres avec mandat en cours": "أعضاء بولاية سارية",
})

Object.assign(translations.en, {
  "Modifiez les filtres ou consultez un autre onglet.":
    "Change the filters or check another tab.",
  "Les notifications et les rappels sont envoyés dans cet espace.":
    "Notifications and reminders appear here.",
  "Notifications non lues": "Unread notifications",
  "La cible de cette notification n’est plus accessible.":
    "The item linked to this notification is no longer accessible.",
})

Object.assign(translations.ar, {
  "Modifiez les filtres ou consultez un autre onglet.":
    "غيّر عوامل التصفية أو راجع علامة تبويب أخرى.",
  "Les notifications et les rappels sont envoyés dans cet espace.":
    "تظهر الإشعارات والتذكيرات هنا.",
  "Notifications non lues": "الإشعارات غير المقروءة",
  "La cible de cette notification n’est plus accessible.":
    "لم يعد العنصر المرتبط بهذا الإشعار متاحًا.",
})

Object.assign(translations.en, {
  "Les événements sont consultables en lecture seule. Les noms et les rôles sont ceux des comptes actuels.":
    "Audit events are read-only. Names and roles reflect the current accounts.",
  "Choisissez une période valide.": "Select a valid date range.",
  "Système ou acteur inconnu": "System or unknown actor",
  Mandats: "Mandates",
  Sièges: "Seats",
  Créer: "Create",
  Réactiver: "Reactivate",
  "Modifier les participants": "Edit participants",
  "Mettre à jour les présences": "Update attendance",
  Proposer: "Propose",
  Réordonner: "Reorder",
  "Ouvrir le scrutin": "Open ballot",
  "Modifier les seuils": "Edit thresholds",
  Déplacer: "Move",
  "Changer le statut": "Change status",
  "Nouvelle version": "New version",
  "Import historique": "Historical import",
  "À signer": "Awaiting signature",
  Signé: "Signed",
  Titre: "Title",
  "Compte actif": "Active account",
  "Identifiant du membre": "Member ID",
  "Identifiant du siège": "Seat ID",
  Libellé: "Label",
  "Date de début": "Start date",
  "Date de fin": "End date",
  "Identifiant de la réunion": "Meeting ID",
  "Date de la réunion": "Meeting date",
  "Heure de début": "Start time",
  "Heure de fin": "End time",
  Lieu: "Location",
  Destinataires: "Recipients",
  Renvoi: "Resend",
  "Présences mises à jour": "Attendance records updated",
  "Votes invalidés": "Invalidated votes",
  "Destinataires notifiés": "Recipients notified",
  "Début effectif": "Actual start",
  "Clôture effective": "Actual close",
  Propositions: "Proposals",
  "Identifiant de la proposition": "Proposal ID",
  "Identifiant de la décision": "Decision ID",
  "Ancien responsable": "Previous assignee",
  "Ancienne échéance": "Previous due date",
  Rang: "Position",
  "Rang précédent": "Previous position",
  Visibilité: "Visibility",
  "Identifiant du fichier": "File ID",
  "Identifiant de la version": "Version ID",
  Source: "Source",
  "Champs modifiés": "Changed fields",
})

Object.assign(translations.ar, {
  "Les événements sont consultables en lecture seule. Les noms et les rôles sont ceux des comptes actuels.":
    "سجل التدقيق للقراءة فقط. الأسماء والأدوار المعروضة تخص الحسابات الحالية.",
  "Choisissez une période valide.": "اختر فترة زمنية صالحة.",
  "Système ou acteur inconnu": "النظام أو مستخدم غير معروف",
  Mandats: "العضويات",
  Sièges: "المقاعد",
  Créer: "إنشاء",
  Réactiver: "إعادة التفعيل",
  "Modifier les participants": "تعديل المشاركين",
  "Mettre à jour les présences": "تحديث الحضور",
  Proposer: "اقتراح",
  Réordonner: "إعادة الترتيب",
  "Ouvrir le scrutin": "فتح الاقتراع",
  "Modifier les seuils": "تعديل العتبات",
  Déplacer: "نقل",
  "Changer le statut": "تغيير الحالة",
  "Nouvelle version": "إصدار جديد",
  "Import historique": "استيراد السجل السابق",
  "À signer": "بانتظار التوقيع",
  Signé: "موقّع",
  Titre: "العنوان",
  "Compte actif": "حساب نشط",
  "Identifiant du membre": "معرّف العضو",
  "Identifiant du siège": "معرّف المقعد",
  Libellé: "التسمية",
  "Date de début": "تاريخ البدء",
  "Date de fin": "تاريخ الانتهاء",
  "Identifiant de la réunion": "معرّف الاجتماع",
  "Date de la réunion": "تاريخ الاجتماع",
  "Heure de début": "وقت البدء",
  "Heure de fin": "وقت الانتهاء",
  Lieu: "المكان",
  Destinataires: "المستلمون",
  Renvoi: "إعادة الإرسال",
  "Présences mises à jour": "سجلات الحضور المحدّثة",
  "Votes invalidés": "الأصوات الملغاة",
  "Destinataires notifiés": "المستلمون الذين تم إشعارهم",
  "Début effectif": "البدء الفعلي",
  "Clôture effective": "الإغلاق الفعلي",
  Propositions: "الاقتراحات",
  "Identifiant de la proposition": "معرّف الاقتراح",
  "Identifiant de la décision": "معرّف القرار",
  "Ancien responsable": "المسؤول السابق",
  "Ancienne échéance": "الموعد السابق",
  Rang: "الترتيب",
  "Rang précédent": "الترتيب السابق",
  Visibilité: "نطاق الاطلاع",
  "Identifiant du fichier": "معرّف الملف",
  "Identifiant de la version": "معرّف الإصدار",
  Source: "المصدر",
  "Champs modifiés": "الحقول المعدّلة",
})

Object.assign(translations.en, {
  "Préparation, relecture et signature des comptes rendus.":
    "Prepare, review and sign meeting minutes.",
  "Brouillon enregistré.": "Draft saved.",
  "Confirmer la signature du PV ?": "Confirm signing the minutes?",
  "Signature enregistrée. Le PV est maintenant verrouillé.":
    "Signature saved. The minutes are now locked.",
  "Signature du président": "Chair's signature",
  "Note de correction": "Correction note",
  "Note de correction obligatoire": "Correction note required",
  "Saisissez une note de correction de 1 à 5 000 caractères.":
    "Enter a correction note of 1 to 5,000 characters.",
  "Archiver le document": "Archive document",
  "Le document a été archivé.": "The document was archived.",
  "Archiver la décision": "Archive decision",
  "Archiver définitivement cette décision ?":
    "Permanently archive this decision?",
  "Les décisions éligibles peuvent être archivées depuis leur détail.":
    "Eligible decisions can be archived from their details.",
})

Object.assign(translations.ar, {
  "Préparation, relecture et signature des comptes rendus.":
    "إعداد محاضر الاجتماعات ومراجعتها وتوقيعها.",
  "Brouillon enregistré.": "تم حفظ المسودة.",
  "Confirmer la signature du PV ?": "هل تريد تأكيد توقيع المحضر؟",
  "Signature enregistrée. Le PV est maintenant verrouillé.":
    "تم تسجيل التوقيع وقفل المحضر.",
  "Signature du président": "توقيع الرئيس",
  "Note de correction": "ملاحظة التصحيح",
  "Note de correction obligatoire": "ملاحظة التصحيح مطلوبة",
  "Saisissez une note de correction de 1 à 5 000 caractères.":
    "أدخل ملاحظة تصحيح من حرف واحد إلى 5000 حرف.",
  "Archiver le document": "أرشفة المستند",
  "Le document a été archivé.": "تمت أرشفة المستند.",
  "Archiver la décision": "أرشفة القرار",
  "Archiver définitivement cette décision ?":
    "هل تريد أرشفة هذا القرار نهائيًا؟",
  "Les décisions éligibles peuvent être archivées depuis leur détail.":
    "يمكن أرشفة القرارات المؤهلة من صفحة تفاصيلها.",
})

export function hasUiText(key: string) {
  return (
    Object.hasOwn(translations.en, key) || Object.hasOwn(translations.ar, key)
  )
}

export function useUiText() {
  const params = useParams<{ lang?: string }>()
  const locale = params.lang ?? "fr"

  return (source: string, values: Record<string, string | number> = {}) => {
    let text =
      locale === "fr" ? source : (translations[locale]?.[source] ?? source)
    for (const [key, value] of Object.entries(values)) {
      text = text.split(`{${key}}`).join(String(value))
    }
    return text
  }
}
