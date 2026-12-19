import type { AccountRole } from "@/generated/prisma/client"
import type { Actor } from "./auth.dto"

import { Errors } from "../../shared/errors"

/**
 * Capacités = opérations confirmées de la matrice « 4.2 » de ARCHITECTURE_BACKEND.md.
 * Elles décrivent ce qu'un RÔLE peut tenter ; les règles d'objet (état de la réunion,
 * propriétaire, mandat, présence, visibilité) restent dans les services métier.
 *
 * Volontairement ABSENTES (aucun rôle) : consulter les choix nominatifs d'autrui,
 * supprimer un document de bibliothèque, modifier ou supprimer un événement d'audit.
 */
export const CAPABILITIES = [
  "accounts.administer", // comptes, annuaire, mandats, sièges
  "meetings.manage", // planifier, modifier, convoquer, annuler
  "meetings.run", // démarrer, clôturer
  "attendance.manage", // présences en séance
  "agenda.readValidated", // points validés d'une réunion accessible
  "agenda.readProposals", // propositions proposées/rejetées d'autrui
  "agenda.propose", // proposer, éditer/retirer sa propre proposition
  "agenda.review", // approuver, rejeter, réordonner
  "decisions.manage", // créer décision, ouvrir/paramétrer/clôturer scrutin
  "ballots.vote", // voter, modifier, retirer son propre vote
  "actions.manage", // gestion complète des actions
  "actions.updateOwnStatus", // statut de sa propre action
  "documents.manage", // créer/éditer/versionner/valider/visibilité
  "minutes.draft", // rédiger, soumettre un PV
  "minutes.review", // retourner pour correction, signer
  "archives.archive", // archiver PV, décision, document éligible
  "audit.read", // consulter le journal d'audit
  "profile.self", // profil personnel
  "notifications.self", // notifications personnelles
] as const

export type Capability = (typeof CAPABILITIES)[number]

export const ROLES = [
  "ADMIN",
  "PRESIDENT",
  "SECRETARY",
  "ARCHIVIST",
  "MEMBER",
] as const satisfies readonly AccountRole[]

const ALL_ROLES = ROLES

const ROLES_BY_CAPABILITY: Record<Capability, readonly AccountRole[]> = {
  "accounts.administer": ["ADMIN"],
  "meetings.manage": ["SECRETARY"],
  "meetings.run": ["PRESIDENT"],
  "attendance.manage": ["PRESIDENT", "SECRETARY"],
  "agenda.readValidated": ALL_ROLES,
  "agenda.readProposals": ["ADMIN", "PRESIDENT", "SECRETARY", "MEMBER"],
  "agenda.propose": ["PRESIDENT", "SECRETARY", "MEMBER"],
  "agenda.review": ["PRESIDENT"],
  // À CONFIRMER : ROLES_ET_PERMISSIONS.md prévoit aussi le secrétaire ; la matrice
  // d'architecture confirmée (§4.2) réserve la création au président seul.
  "decisions.manage": ["PRESIDENT"],
  "ballots.vote": ["PRESIDENT", "SECRETARY", "MEMBER"],
  "actions.manage": ["PRESIDENT", "SECRETARY"],
  "actions.updateOwnStatus": ["PRESIDENT", "SECRETARY", "MEMBER"],
  "documents.manage": ["SECRETARY"],
  "minutes.draft": ["SECRETARY"],
  "minutes.review": ["PRESIDENT"],
  "archives.archive": ["ARCHIVIST"],
  "audit.read": ["ADMIN"],
  "profile.self": ALL_ROLES,
  "notifications.self": ALL_ROLES,
}

function capabilitiesFor(role: AccountRole): readonly Capability[] {
  return CAPABILITIES.filter((capability) =>
    ROLES_BY_CAPABILITY[capability].includes(role)
  )
}

// Écrit rôle par rôle : si un rôle est ajouté à l'enum Prisma, TypeScript refuse de compiler.
const CAPABILITIES_BY_ROLE: Record<AccountRole, readonly Capability[]> = {
  ADMIN: capabilitiesFor("ADMIN"),
  PRESIDENT: capabilitiesFor("PRESIDENT"),
  SECRETARY: capabilitiesFor("SECRETARY"),
  ARCHIVIST: capabilitiesFor("ARCHIVIST"),
  MEMBER: capabilitiesFor("MEMBER"),
}

export function capabilitiesOf(role: AccountRole): readonly Capability[] {
  return CAPABILITIES_BY_ROLE[role]
}

export function hasCapability(role: AccountRole, capability: Capability) {
  return ROLES_BY_CAPABILITY[capability].includes(role)
}

/**
 * À appeler dans les services (jamais fondée sur des données du client) :
 * lève un 403 si le rôle réel du compte n'a pas la capacité.
 */
export function requireCapability(
  actor: Pick<Actor, "role">,
  capability: Capability
): void {
  if (!hasCapability(actor.role, capability)) throw Errors.forbidden()
}
