import type { DemoRole } from "./auth/permissions"

export type DemoAccount = {
  id: string
  firstName: string
  lastName: string
  email: string
  role: DemoRole
  roleLabel: string
  memberId?: string
  seatId?: string
  isActive?: boolean
  seedAccountId?: string
  seedMemberId?: string
}

// UUID du seed correspondant aux clés des fixtures utilisées dans les modules locaux.
export const demoAccounts: DemoAccount[] = [
  {
    id: "u-admin",
    seedAccountId: "2865a8ef-a60f-527f-80f2-522b508f3ff0",
    firstName: "Amine",
    lastName: "Bensaïd",
    email: "admin@comite.test",
    role: "admin",
    roleLabel: "Administrateur",
  },
  {
    id: "u-president",
    seedAccountId: "0c0ccab6-0606-5326-8ba1-b542be9a304d",
    firstName: "Karim",
    lastName: "Haddad",
    email: "president@comite.test",
    role: "president",
    roleLabel: "Président du comité",
    seatId: "s1",
    memberId: "m1",
    seedMemberId: "6738dad3-44ba-5300-a1bf-2f7b8c6df4a1",
  },
  {
    id: "u-secretary",
    seedAccountId: "6fcf7bf2-bebf-5bfc-add1-db1332255b96",
    firstName: "Lina",
    lastName: "Amrane",
    email: "secretaire@comite.test",
    role: "secretary",
    roleLabel: "Secrétaire",
    seatId: "s2",
    memberId: "m2",
    seedMemberId: "e4ff90bb-b96a-5bad-baf8-a96103cd9b88",
  },
  {
    id: "u-archive",
    seedAccountId: "74adb6e4-deb1-5e5c-9300-aa4052d6d272",
    firstName: "Amine",
    lastName: "Cherif",
    email: "archives@comite.test",
    role: "archivist",
    roleLabel: "Responsable des archives",
    seatId: "s5",
    memberId: "m5",
    seedMemberId: "109b23a7-0951-5aa7-9ec8-1c75de90a5d3",
  },
  {
    id: "u-member",
    seedAccountId: "ba3249fe-7169-5af0-90cc-8be281b9b1eb",
    firstName: "Nadia",
    lastName: "Bouzid",
    email: "membre@comite.test",
    role: "member",
    roleLabel: "Membre du comité",
    seatId: "s3",
    memberId: "m3",
    seedMemberId: "543d7db2-ef36-5808-8b15-4936d1b25143",
  },
  {
    id: "u-member-m4",
    seedAccountId: "6a956aa8-ede3-5475-8421-5dfe264c1d88",
    firstName: "Yanis",
    lastName: "Aït Ali",
    email: "yanis@comite.test",
    role: "member",
    roleLabel: "Membre du comité",
    seatId: "s4",
    memberId: "m4",
    seedMemberId: "88cf7143-a2b0-5a42-9950-23a17ce3ed1b",
  },
  {
    id: "u-member-m6",
    seedAccountId: "b70d388c-970e-5223-9bad-eb3e57f2847d",
    firstName: "Sara",
    lastName: "Bensaïd",
    email: "sara@comite.test",
    role: "member",
    roleLabel: "Membre suppléante",
    seatId: "s3",
    memberId: "m6",
    seedMemberId: "1aa9bf42-5835-58ed-b904-00c7a945f1e2",
  },
]
