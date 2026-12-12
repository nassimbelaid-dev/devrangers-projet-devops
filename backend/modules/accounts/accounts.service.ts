import { Prisma } from "@/generated/prisma/client"
import { readDb, runInCommitteeTransaction } from "@backend/db/transaction"
import { AppError, Errors } from "@backend/shared/errors"

import type { DbClient, Tx } from "@backend/db/transaction"
import type { Actor } from "../auth/auth.dto"
import type {
  AccountDto,
  AccountIdentity,
  AccountsQuery,
  CreateAccountInput,
  UpdateAccountInput,
} from "./accounts.dto"

import { record } from "../audit/audit.service"
import { revalidateActor, revokeSessions } from "../auth/auth.service"
import { hashPassword } from "../auth/password"
import { requireCapability } from "../auth/permissions"
import { accountIdentitySchema } from "./accounts.dto"
import * as repository from "./accounts.repository"

const capability = "accounts.administer"
const identityFields = [
  "firstName",
  "lastName",
  "email",
  "role",
  "memberId",
] as const

const emailConflict = () =>
  new AppError(409, "ACCOUNT_EMAIL_CONFLICT", "Cet e-mail est déjà utilisé.")
const memberConflict = () =>
  new AppError(
    409,
    "ACCOUNT_MEMBER_CONFLICT",
    "Ce membre est déjà rattaché à un compte."
  )
const lastActiveAdmin = () =>
  new AppError(
    409,
    "LAST_ACTIVE_ADMIN",
    "Au moins un administrateur actif doit subsister."
  )
const memberNotFound = () => Errors.notFound("Membre introuvable.")

function mapAccountWriteError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // Prisma expose target sur certains moteurs et la contrainte du pilote avec adapter-pg.
    const adapter = error.meta?.driverAdapterError as
      | { cause?: { constraint?: { fields?: string[]; index?: string } } }
      | undefined
    const constraint = adapter?.cause?.constraint
    const target = error.meta?.target
    const identifiers = [
      ...(Array.isArray(target) ? target : [target]),
      ...(constraint?.fields ?? []),
      constraint?.index,
      error.meta?.field_name,
    ]
    const memberKey = identifiers.some((key) =>
      [
        "member_id",
        "memberId",
        "accounts_member_id_key",
        "accounts_member_id_fkey",
      ].includes(String(key))
    )
    if (error.code === "P2002") {
      if (memberKey) throw memberConflict()
      if (
        identifiers.some(
          (key) => key === "email" || key === "accounts_email_key"
        )
      ) {
        throw emailConflict()
      }
    }
    if (error.code === "P2003" && memberKey) throw memberNotFound()
  }
  throw error
}

async function requireAccount(db: DbClient, id: string) {
  const account = await repository.findAccount(db, id)
  if (!account) throw Errors.notFound("Compte introuvable.")
  return account
}

async function assertAvailable(tx: Tx, data: AccountIdentity, id?: string) {
  const emailOwner = await repository.findAccountByEmail(tx, data.email)
  if (emailOwner && emailOwner.id !== id) throw emailConflict()

  if (data.memberId !== null) {
    if (!(await repository.findMember(tx, data.memberId)))
      throw memberNotFound()
    const memberOwner = await repository.findAccountByMember(tx, data.memberId)
    if (memberOwner && memberOwner.id !== id) throw memberConflict()
  }
}

async function protectActiveAdmin(tx: Tx, account: AccountDto) {
  if (
    account.isActive &&
    account.role === "ADMIN" &&
    (await repository.countActiveAdmins(tx)) <= 1
  ) {
    throw lastActiveAdmin()
  }
}

export async function listAccounts(actor: Actor, query: AccountsQuery) {
  requireCapability(actor, capability)
  // Une page et son total proviennent du même instantané PostgreSQL.
  const { rows, total } = await readDb.$transaction(
    (tx) => repository.listAccounts(tx, query),
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
  )
  return {
    data: rows,
    page: { number: query.page, size: query.pageSize, total },
  }
}

export function getAccount(actor: Actor, id: string) {
  requireCapability(actor, capability)
  return requireAccount(readDb, id)
}

export async function createAccount(
  actor: Actor,
  { password, ...data }: CreateAccountInput
) {
  requireCapability(actor, capability)
  const passwordHash = await hashPassword(password)

  return runInCommitteeTransaction(async (tx) => {
    const current = await revalidateActor(tx, actor)
    requireCapability(current, capability)
    await assertAvailable(tx, data)

    const account = await repository
      .insertAccount(tx, { ...data, passwordHash })
      .catch(mapAccountWriteError)
    await record(tx, {
      actorAccountId: current.accountId,
      entityType: "account",
      entityId: account.id,
      operation: "CREATE_ACCOUNT",
      details: {
        fields: identityFields.filter(
          (field) => field !== "memberId" || data.memberId !== null
        ),
        isActive: true,
      },
    })
    return account
  })
}

export function updateAccount(
  actor: Actor,
  id: string,
  input: UpdateAccountInput
) {
  return runInCommitteeTransaction(async (tx) => {
    const current = await revalidateActor(tx, actor)
    requireCapability(current, capability)
    const target = await requireAccount(tx, id)
    const before = {
      firstName: target.firstName,
      lastName: target.lastName,
      email: target.email,
      role: target.role,
      memberId: target.member?.id ?? null,
    }
    const next = { ...before, ...input }
    accountIdentitySchema.parse(next)
    const fields = identityFields.filter(
      (field) => next[field] !== before[field]
    )
    if (next.role !== "ADMIN" && target.role === "ADMIN")
      await protectActiveAdmin(tx, target)
    await assertAvailable(tx, next, id)
    if (fields.length === 0) return target

    const changes = Object.fromEntries(
      fields.map((field) => [field, next[field]])
    )
    const account = await repository
      .updateAccount(tx, id, changes)
      .catch(mapAccountWriteError)
    if (
      fields.some(
        (field) => field === "email" || field === "role" || field === "memberId"
      )
    ) {
      await revokeSessions(tx, id)
    }
    await record(tx, {
      actorAccountId: current.accountId,
      entityType: "account",
      entityId: id,
      operation: "UPDATE_ACCOUNT",
      details: { fields },
    })
    return account
  })
}

export function setAccountStatus(actor: Actor, id: string, isActive: boolean) {
  return runInCommitteeTransaction(async (tx) => {
    const current = await revalidateActor(tx, actor)
    requireCapability(current, capability)
    const target = await requireAccount(tx, id)
    if (target.isActive === isActive) return target
    if (!isActive) await protectActiveAdmin(tx, target)

    const account = await repository.updateAccount(tx, id, { isActive })
    await revokeSessions(tx, id)
    await record(tx, {
      actorAccountId: current.accountId,
      entityType: "account",
      entityId: id,
      operation: isActive ? "REACTIVATE_ACCOUNT" : "DEACTIVATE_ACCOUNT",
      details: { fields: ["isActive"], isActive },
    })
    return account
  })
}
