import type { Prisma } from "@/generated/prisma/client"
import type { DbClient, Tx } from "@backend/db/transaction"
import type { AccountDto, AccountIdentity, AccountsQuery } from "./accounts.dto"

const accountSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  isActive: true,
  member: { select: { id: true, fullName: true } },
} satisfies Prisma.AccountSelect

export async function listAccounts(tx: Tx, { page, pageSize }: AccountsQuery) {
  const total = await tx.account.count()
  if (page > Math.ceil(total / pageSize)) return { rows: [], total }

  const rows = await tx.account.findMany({
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: accountSelect,
  })
  return { rows, total }
}

export function findAccount(
  db: DbClient,
  id: string
): Promise<AccountDto | null> {
  return db.account.findUnique({ where: { id }, select: accountSelect })
}

export function findAccountByEmail(tx: Tx, email: string) {
  return tx.account.findUnique({ where: { email }, select: { id: true } })
}

export function findAccountByMember(tx: Tx, memberId: string) {
  return tx.account.findUnique({ where: { memberId }, select: { id: true } })
}

export function findMember(tx: Tx, id: string) {
  return tx.member.findUnique({ where: { id }, select: { id: true } })
}

export function countActiveAdmins(tx: Tx) {
  return tx.account.count({ where: { role: "ADMIN", isActive: true } })
}

export function insertAccount(
  tx: Tx,
  data: AccountIdentity & { passwordHash: string }
): Promise<AccountDto> {
  return tx.account.create({
    data: { ...data, isActive: true },
    select: accountSelect,
  })
}

export function updateAccount(
  tx: Tx,
  id: string,
  data: Partial<AccountIdentity> & { isActive?: boolean }
): Promise<AccountDto> {
  return tx.account.update({ where: { id }, data, select: accountSelect })
}
