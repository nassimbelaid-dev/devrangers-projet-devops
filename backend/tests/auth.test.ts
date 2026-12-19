import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { after, before, beforeEach, describe, it } from "node:test"

import type { TestRun } from "../../tests/database/environment"

import {
  provision,
  runPnpm,
  withConnection,
} from "../../tests/database/environment"

/**
 * Tests de l'authentification serveur (connexion, session, déconnexion, RBAC).
 *
 * Ils s'exécutent sur une base PostgreSQL vierge et dédiée, créée par
 * tests/database/environment.ts (jamais sur la base de développement), avec les
 * sept migrations et le seed de démonstration. Les routes sont appelées directement
 * avec des objets Request : aucun serveur Next.js n'est nécessaire.
 *
 * Lancement : pnpm test:backend (Docker et la base de contrôle doivent être prêts,
 * voir docs/database/TESTS_BDD.md).
 */

const ORIGIN = "http://localhost:3000"
const SIGN_IN = "/api/v1/auth/sign-in"
const SIGN_OUT = "/api/v1/auth/sign-out"
const ME = "/api/v1/me"
const MAX_ATTEMPTS = 5

let run: TestRun
let b: Awaited<ReturnType<typeof loadBackend>>

/** Charge le backend APRÈS la configuration de l'environnement (Prisma lit DATABASE_URL). */
async function loadBackend() {
  const [
    signInModule,
    signOutModule,
    meModule,
    handler,
    service,
    password,
    permissions,
    session,
    rateLimit,
    transaction,
    maintenance,
    env,
    prismaModule,
  ] = await Promise.all([
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/app/api/v1/auth/sign-out/route"),
    import("@/app/api/v1/me/route"),
    import("@backend/http/handler"),
    import("@backend/modules/auth/auth.service"),
    import("@backend/modules/auth/password"),
    import("@backend/modules/auth/permissions"),
    import("@backend/modules/auth/session"),
    import("@backend/modules/auth/rate-limit"),
    import("@backend/db/transaction"),
    import("@backend/jobs/maintenance"),
    import("@backend/config/env"),
    import("@/lib/prisma"),
  ])
  return {
    signInRoute: signInModule.POST,
    signOutRoute: signOutModule.POST,
    meRoute: meModule.GET,
    handler,
    service,
    password,
    permissions,
    session,
    rateLimit,
    transaction,
    maintenance,
    env,
    prisma: prismaModule.prisma,
  }
}

/* --------------------------------- Outils ----------------------------------- */

type Options = RequestInit & { cookie?: string; origin?: string | null }

function request(path: string, options: Options = {}) {
  const { cookie, origin, ...init } = options
  const headers = new Headers(init.headers)
  const method = (init.method ?? "GET").toUpperCase()
  if (method !== "GET" && origin !== null)
    headers.set("origin", origin ?? ORIGIN)
  if (cookie) headers.set("cookie", cookie)
  return new Request(`${ORIGIN}${path}`, { ...init, headers })
}

const jsonBody = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
})

function signIn(email: string, password = run.password, options: Options = {}) {
  return b.signInRoute(
    request(SIGN_IN, { ...jsonBody({ email, password }), ...options })
  )
}

/** Premier cookie « nom=valeur » d'une réponse. */
const cookieOf = (response: Response) =>
  (response.headers.getSetCookie()[0] ?? "").split(";")[0]

const me = (cookie?: string) => b.meRoute(request(ME, { cookie }))

const sha256 = (value: string) =>
  createHash("sha256").update(value, "utf8").digest("hex")

const sql = <T = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
) =>
  withConnection(run, async (db) => (await db.query(text, params)).rows as T[])

const accountId = async (email: string) =>
  (
    await sql<{ id: string }>("SELECT id FROM accounts WHERE email = $1", [
      email,
    ])
  )[0].id

/** Session déjà expirée (la contrainte exige expires_at > created_at). */
const insertExpiredSession = async (account: string, label: string) =>
  sql(
    `INSERT INTO account_sessions(id, account_id, token_hash, created_at, expires_at)
     VALUES (gen_random_uuid(), $1, $2, now() - interval '2 hours', now() - interval '1 hour')`,
    [account, sha256(label)]
  )

/* ------------------------------ Préparation --------------------------------- */

before(async () => {
  run = await provision() // base vierge dédiée, nom comite_scientifique_test_<hex>
  runPnpm(run, "db:migrate:deploy")
  runPnpm(run, "db:seed") // 7 comptes de démonstration, mot de passe = run.password

  // Sécurité : ne jamais laisser Prisma pointer ailleurs que sur la base de rejeu.
  process.env.DATABASE_URL = run.url.href
  assert.match(run.url.pathname, /^\/comite_scientifique_test_[0-9a-f]{16}$/)
  process.env.APP_ORIGIN = ORIGIN
  process.env.TRUST_PROXY = "false"
  process.env.SESSION_TTL_SECONDS = "43200"
  process.env.LOGIN_MAX_ATTEMPTS = String(MAX_ATTEMPTS)
  process.env.LOGIN_WINDOW_SECONDS = "900"
  process.env.SCRYPT_MAX_CONCURRENCY = "2"

  b = await loadBackend()
  b.env.resetEnvCache()
})

beforeEach(async () => {
  b.rateLimit.resetLoginRateLimits()
  await sql("DELETE FROM account_sessions")
})

after(async () => {
  await b?.prisma.$disconnect()
})

/* ---------------------------------- Tests ----------------------------------- */

describe("mots de passe", () => {
  it("accepte le hash produit par le seed et refuse un mauvais mot de passe", async () => {
    const [{ password_hash: stored }] = await sql<{ password_hash: string }>(
      "SELECT password_hash FROM accounts WHERE email = 'admin@comite.test'"
    )
    assert.match(stored, /^scrypt\$ln=17,r=8,p=1\$/)
    assert.equal(await b.password.verifyPassword(run.password, stored), true)
    assert.equal(
      await b.password.verifyPassword(run.password + "x", stored),
      false
    )
  })

  it("renvoie false (sans lever d'erreur) pour un hash absent ou mal formé", async () => {
    assert.equal(await b.password.verifyPassword("abcdefgh", null), false)
    assert.equal(
      await b.password.verifyPassword("abcdefgh", "pas-un-hash"),
      false
    )
    assert.equal(
      await b.password.verifyPassword(
        "a".repeat(2000),
        "scrypt$ln=17,r=8,p=1$x$y"
      ),
      false
    )
  })

  it("produit des hashs compatibles avec le seed", async () => {
    const hash = await b.password.hashPassword("MotDePasse-Test-1")
    assert.match(hash, /^scrypt\$ln=17,r=8,p=1\$[\w-]{22}\$[\w-]{86}$/)
    assert.equal(
      await b.password.verifyPassword("MotDePasse-Test-1", hash),
      true
    )
  })
})

describe("connexion", () => {
  it("200, cookie sécurisé, aucune donnée sensible, session hachée en base", async () => {
    const response = await signIn("president@comite.test")
    assert.equal(response.status, 200)

    const setCookie = response.headers.getSetCookie()[0]
    assert.match(setCookie, /^comite_session=[\w-]{43};/)
    assert.match(setCookie, /HttpOnly/)
    assert.match(setCookie, /SameSite=Lax/)
    assert.match(setCookie, /Path=\//)
    assert.match(setCookie, /Max-Age=\d+/)
    assert.doesNotMatch(setCookie, /Secure/) // HTTP en local
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    assert.ok(response.headers.get("x-request-id"))

    const token = setCookie.split(";")[0].split("=")[1]
    const text = await response.text()
    for (const secret of [
      token,
      "passwordHash",
      "password_hash",
      "scrypt$",
      run.password,
    ]) {
      assert.equal(
        text.includes(secret),
        false,
        `la réponse contient « ${secret.slice(0, 8)}… »`
      )
    }
    const { data } = JSON.parse(text)
    assert.equal(data.user.email, "president@comite.test")
    assert.equal(data.user.role, "PRESIDENT")
    assert.ok(data.user.member?.id)
    assert.ok(new Date(data.expiresAt).getTime() > Date.now())

    const rows = await sql<{ token_hash: string; expires_at: Date }>(
      `SELECT s.token_hash, s.expires_at FROM account_sessions s
       JOIN accounts a ON a.id = s.account_id WHERE a.email = 'president@comite.test'`
    )
    assert.equal(rows.length, 1)
    assert.match(rows[0].token_hash, /^[0-9a-f]{64}$/)
    assert.notEqual(rows[0].token_hash, token) // jamais le jeton brut
    assert.equal(rows[0].token_hash, sha256(token)) // SHA-256 du jeton exact
    const remaining = rows[0].expires_at.getTime() - Date.now()
    assert.ok(
      Math.abs(remaining - 12 * 3600 * 1000) < 60_000,
      `durée attendue 12 h, obtenue ${(remaining / 3600000).toFixed(3)} h`
    )
  })

  it("401 identique pour mauvais mot de passe, compte inconnu et compte inactif", async () => {
    await sql(
      "UPDATE accounts SET is_active = false WHERE email = 'yanis@comite.test'"
    )
    try {
      const responses = [
        await signIn("admin@comite.test", "mauvais-mot-de-passe"),
        await signIn("inconnu@comite.test"),
        await signIn("yanis@comite.test"), // bon mot de passe, compte désactivé
      ]
      const bodies: { error: { code: string; message: string } }[] = []
      for (const response of responses) {
        assert.equal(response.status, 401)
        assert.equal(response.headers.getSetCookie().length, 0)
        bodies.push(await response.json())
      }
      assert.deepEqual(
        [
          ...new Set(
            bodies.map((body) => `${body.error.code}|${body.error.message}`)
          ),
        ].length,
        1
      )
      assert.equal(bodies[0].error.code, "INVALID_CREDENTIALS")
    } finally {
      await sql(
        "UPDATE accounts SET is_active = true WHERE email = 'yanis@comite.test'"
      )
    }
    assert.equal((await sql("SELECT 1 FROM account_sessions")).length, 0)
  })

  it("normalise l'e-mail (espaces et majuscules)", async () => {
    const response = await signIn("  ADMIN@Comite.Test ")
    assert.equal(response.status, 200)
  })

  it("400 si les données sont invalides ou contiennent un champ inconnu", async () => {
    for (const body of [
      { email: "pas-un-mail", password: "x" },
      { email: "admin@comite.test" },
      { email: "admin@comite.test", password: "" },
      { email: "admin@comite.test", password: "x", role: "ADMIN" },
    ]) {
      const response = await b.signInRoute(request(SIGN_IN, jsonBody(body)))
      assert.equal(response.status, 400)
      assert.equal((await response.json()).error.code, "VALIDATION_ERROR")
    }
  })

  it("415 sans Content-Type JSON, 400 si le JSON est mal formé, 413 si le corps est trop gros", async () => {
    const wrongType = await b.signInRoute(
      request(SIGN_IN, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "x",
      })
    )
    assert.equal(wrongType.status, 415)

    const malformed = await b.signInRoute(
      request(SIGN_IN, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{oups",
      })
    )
    assert.equal(malformed.status, 400)
    assert.equal((await malformed.json()).error.code, "MALFORMED_JSON")

    const huge = await signIn("admin@comite.test", "a".repeat(20_000))
    assert.equal(huge.status, 413)
  })

  it("403 si l'en-tête Origin est absent ou différent", async () => {
    for (const origin of [
      null,
      "http://evil.example",
      "http://localhost:3001",
    ]) {
      const response = await signIn("admin@comite.test", run.password, {
        origin,
      })
      assert.equal(response.status, 403)
      assert.equal((await response.json()).error.code, "ORIGIN_FORBIDDEN")
    }
    assert.equal((await sql("SELECT 1 FROM account_sessions")).length, 0)
  })

  it("429 après 5 échecs consécutifs, avec Retry-After, même avec le bon mot de passe", async () => {
    // Adresse inexistante : le blocage ne touche aucun vrai compte.
    const email = "limite-test@comite.test"
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      assert.equal((await signIn(email, "mauvais")).status, 401)
    }
    const blocked = await signIn(email, "mauvais")
    assert.equal(blocked.status, 429)
    assert.ok(Number(blocked.headers.get("retry-after")) > 0)
    assert.equal((await blocked.json()).error.code, "TOO_MANY_ATTEMPTS")
  })

  it("la connexion réussie remet le compteur d'échecs à zéro", async () => {
    for (let attempt = 0; attempt < MAX_ATTEMPTS - 1; attempt++) {
      assert.equal((await signIn("membre@comite.test", "mauvais")).status, 401)
    }
    assert.equal((await signIn("membre@comite.test")).status, 200)
    for (let attempt = 0; attempt < MAX_ATTEMPTS - 1; attempt++) {
      assert.equal((await signIn("membre@comite.test", "mauvais")).status, 401)
    }
    assert.equal((await signIn("membre@comite.test")).status, 200)
  })

  it("six connexions simultanées réussissent (dérivations scrypt bornées)", async () => {
    const responses = await Promise.all(
      Array.from({ length: 6 }, () => signIn("secretaire@comite.test"))
    )
    assert.deepEqual(
      responses.map((response) => response.status),
      [200, 200, 200, 200, 200, 200]
    )
    assert.equal(
      (await sql("SELECT 1 FROM account_sessions")).length,
      6,
      "une session distincte par connexion"
    )
  })
})

describe("utilisateur connecté (GET /me)", () => {
  it("401 sans cookie, avec un jeton inconnu ou mal formé", async () => {
    for (const cookie of [
      undefined,
      "comite_session=" + "a".repeat(43),
      "comite_session=nimporte-quoi",
      "autre_cookie=1",
    ]) {
      const response = await me(cookie)
      assert.equal(response.status, 401)
      assert.equal((await response.json()).error.code, "UNAUTHENTICATED")
    }
  })

  it("200 avec l'identité et le lien membre ; jamais de donnée sensible", async () => {
    const cookie = cookieOf(await signIn("secretaire@comite.test"))
    const response = await me(cookie)
    assert.equal(response.status, 200)
    const text = await response.text()
    assert.equal(text.includes("scrypt"), false)
    assert.equal(text.includes("password"), false)
    const { data } = JSON.parse(text)
    assert.equal(data.email, "secretaire@comite.test")
    assert.equal(data.role, "SECRETARY")
    assert.ok(data.member?.id && data.member?.fullName)
  })

  it("l'administrateur n'a pas de membre associé", async () => {
    const cookie = cookieOf(await signIn("admin@comite.test"))
    const { data } = await (await me(cookie)).json()
    assert.equal(data.member, null)
  })

  it("session expirée : 401 et effacement du cookie", async () => {
    const cookie = cookieOf(await signIn("membre@comite.test"))
    await sql(
      `UPDATE account_sessions SET created_at = now() - interval '2 hours',
       expires_at = now() - interval '1 hour'`
    )
    const response = await me(cookie)
    assert.equal(response.status, 401)
    assert.match(response.headers.getSetCookie()[0], /Max-Age=0/)
  })

  it("compte désactivé après la connexion : refus immédiat", async () => {
    const cookie = cookieOf(await signIn("yanis@comite.test"))
    assert.equal((await me(cookie)).status, 200)
    await sql(
      "UPDATE accounts SET is_active = false WHERE email = 'yanis@comite.test'"
    )
    try {
      assert.equal((await me(cookie)).status, 401)
    } finally {
      await sql(
        "UPDATE accounts SET is_active = true WHERE email = 'yanis@comite.test'"
      )
    }
  })
})

describe("déconnexion", () => {
  it("204, cookie effacé, session supprimée, jeton inutilisable ensuite", async () => {
    const cookie = cookieOf(await signIn("archives@comite.test"))
    const out = await b.signOutRoute(
      request(SIGN_OUT, { method: "POST", cookie })
    )
    assert.equal(out.status, 204)
    assert.match(out.headers.getSetCookie()[0], /^comite_session=;/)
    assert.match(out.headers.getSetCookie()[0], /Max-Age=0/)
    assert.equal((await sql("SELECT 1 FROM account_sessions")).length, 0)
    assert.equal((await me(cookie)).status, 401)
  })

  it("ne supprime que la session présentée", async () => {
    const first = cookieOf(await signIn("admin@comite.test"))
    const second = cookieOf(await signIn("admin@comite.test"))
    await b.signOutRoute(request(SIGN_OUT, { method: "POST", cookie: first }))
    assert.equal((await me(first)).status, 401)
    assert.equal((await me(second)).status, 200)
  })

  it("est idempotente : 204 même sans cookie ou avec un jeton inconnu", async () => {
    assert.equal(
      (await b.signOutRoute(request(SIGN_OUT, { method: "POST" }))).status,
      204
    )
    assert.equal(
      (
        await b.signOutRoute(
          request(SIGN_OUT, {
            method: "POST",
            cookie: "comite_session=" + "b".repeat(43),
          })
        )
      ).status,
      204
    )
  })

  it("403 si l'origine est incorrecte (la session n'est pas supprimée)", async () => {
    const cookie = cookieOf(await signIn("admin@comite.test"))
    const out = await b.signOutRoute(
      request(SIGN_OUT, {
        method: "POST",
        cookie,
        origin: "http://evil.example",
      })
    )
    assert.equal(out.status, 403)
    assert.equal((await me(cookie)).status, 200)
  })
})

describe("révocation et maintenance", () => {
  it("revokeSessions supprime toutes les sessions du compte et aucune autre", async () => {
    const admin1 = cookieOf(await signIn("admin@comite.test"))
    const admin2 = cookieOf(await signIn("admin@comite.test"))
    const other = cookieOf(await signIn("president@comite.test"))
    const id = await accountId("admin@comite.test")

    const deleted = await b.transaction.runInCommitteeTransaction((tx) =>
      b.service.revokeSessions(tx, id)
    )
    assert.equal(deleted, 2)
    assert.equal((await me(admin1)).status, 401)
    assert.equal((await me(admin2)).status, 401)
    assert.equal((await me(other)).status, 200)
  })

  it("purgeExpiredSessions supprime les sessions expirées par lots et conserve les valides", async () => {
    const id = await accountId("membre@comite.test")
    for (const label of ["a", "b", "c"])
      await insertExpiredSession(id, `expiree-${label}`)
    const valid = cookieOf(await signIn("membre@comite.test"))

    const deleted = await b.service.purgeExpiredSessions(new Date(), 2) // lots de 2
    assert.equal(deleted, 3)
    assert.equal((await sql("SELECT 1 FROM account_sessions")).length, 1)
    assert.equal((await me(valid)).status, 200)
  })

  it("runMaintenance purge les sessions expirées et retourne un compte rendu", async () => {
    await insertExpiredSession(
      await accountId("yanis@comite.test"),
      "expiree-job"
    )
    const report = await b.maintenance.runMaintenance()
    assert.equal(report.expiredSessionsDeleted, 1)
    assert.ok(report.ranAt)
  })
})

describe("rôles et permissions", () => {
  const expected = {
    ADMIN: [
      "accounts.administer",
      "agenda.readProposals",
      "agenda.readValidated",
      "audit.read",
      "notifications.self",
      "profile.self",
    ],
    ARCHIVIST: [
      "agenda.readValidated",
      "archives.archive",
      "notifications.self",
      "profile.self",
    ],
    MEMBER: [
      "actions.updateOwnStatus",
      "agenda.propose",
      "agenda.readProposals",
      "agenda.readValidated",
      "ballots.vote",
      "notifications.self",
      "profile.self",
    ],
    PRESIDENT: [
      "actions.manage",
      "actions.updateOwnStatus",
      "agenda.propose",
      "agenda.readProposals",
      "agenda.readValidated",
      "agenda.review",
      "attendance.manage",
      "ballots.vote",
      "decisions.manage",
      "meetings.run",
      "minutes.review",
      "notifications.self",
      "profile.self",
    ],
    SECRETARY: [
      "actions.manage",
      "actions.updateOwnStatus",
      "agenda.propose",
      "agenda.readProposals",
      "agenda.readValidated",
      "attendance.manage",
      "ballots.vote",
      "documents.manage",
      "meetings.manage",
      "minutes.draft",
      "notifications.self",
      "profile.self",
    ],
  } as const

  const accounts = {
    "admin@comite.test": "ADMIN",
    "president@comite.test": "PRESIDENT",
    "secretaire@comite.test": "SECRETARY",
    "archives@comite.test": "ARCHIVIST",
    "membre@comite.test": "MEMBER",
    "yanis@comite.test": "MEMBER",
    "sara@comite.test": "MEMBER",
  } as const

  it("chaque compte de démonstration a le bon rôle et les capacités de la matrice", async () => {
    for (const [email, role] of Object.entries(accounts)) {
      const cookie = cookieOf(await signIn(email))
      const { data } = await (await me(cookie)).json()
      assert.equal(data.role, role, email)
      assert.deepEqual(
        [...data.capabilities].sort(),
        [...expected[role]],
        email
      )
    }
  })

  it("ADMIN, président, secrétaire et archiviste ont des droits disjoints sur les actions sensibles", () => {
    const can = b.permissions.hasCapability
    assert.equal(can("ADMIN", "meetings.run"), false)
    assert.equal(can("ADMIN", "minutes.review"), false)
    assert.equal(can("ADMIN", "ballots.vote"), false)
    assert.equal(can("SECRETARY", "agenda.review"), false)
    assert.equal(can("SECRETARY", "minutes.review"), false)
    assert.equal(can("MEMBER", "meetings.manage"), false)
    assert.equal(can("MEMBER", "actions.manage"), false)
    assert.equal(can("PRESIDENT", "minutes.draft"), false)
    assert.equal(can("PRESIDENT", "archives.archive"), false)
    assert.equal(can("ARCHIVIST", "archives.archive"), true)
    for (const role of ["ADMIN", "PRESIDENT", "SECRETARY", "MEMBER"] as const) {
      assert.equal(can(role, "archives.archive"), false, role)
    }
  })

  it("requireCapability lève une erreur 403 pour un rôle sans la capacité", () => {
    assert.throws(
      () => b.permissions.requireCapability({ role: "MEMBER" }, "audit.read"),
      (error: unknown) => (error as { status?: number }).status === 403
    )
    assert.doesNotThrow(() =>
      b.permissions.requireCapability({ role: "ADMIN" }, "audit.read")
    )
  })

  it("protectedHandler : 401 sans session, 403 pour le mauvais rôle, 200 pour le bon", async () => {
    const audit = b.handler.protectedHandler(
      { capability: "audit.read" },
      async () => ({
        data: { ok: true },
      })
    )
    const asMember = cookieOf(await signIn("membre@comite.test"))
    const asAdmin = cookieOf(await signIn("admin@comite.test"))

    assert.equal((await audit(request("/test"))).status, 401)
    const forbidden = await audit(request("/test", { cookie: asMember }))
    assert.equal(forbidden.status, 403)
    assert.equal((await forbidden.json()).error.code, "FORBIDDEN")
    assert.equal(
      (await audit(request("/test", { cookie: asAdmin }))).status,
      200
    )
  })

  it("protectedHandler : une écriture exige aussi l'origine exacte", async () => {
    const write = b.handler.protectedHandler({}, async () => ({
      data: { ok: true },
    }))
    const cookie = cookieOf(await signIn("admin@comite.test"))
    const post = (origin?: string | null) =>
      write(request("/test", { method: "POST", cookie, origin }))
    assert.equal((await post()).status, 200)
    assert.equal((await post("http://evil.example")).status, 403)
    assert.equal((await post(null)).status, 403)
  })
})

describe("cookie en HTTPS", () => {
  it("préfixe __Host- et attribut Secure quand APP_ORIGIN est en https", () => {
    const previous = process.env.APP_ORIGIN
    process.env.APP_ORIGIN = "https://comite.example"
    b.env.resetEnvCache()
    try {
      const cookie = b.session.buildSessionCookie(
        "x".repeat(43),
        new Date(Date.now() + 60_000)
      )
      assert.match(cookie, /^__Host-comite_session=/)
      assert.match(cookie, /; Secure/)
      assert.match(cookie, /Path=\//)
      assert.doesNotMatch(cookie, /Domain=/)
    } finally {
      process.env.APP_ORIGIN = previous
      b.env.resetEnvCache()
    }
  })

  it("les jetons sont aléatoires, de 43 caractères, et seul leur SHA-256 est calculé", () => {
    const first = b.session.generateSessionToken()
    const second = b.session.generateSessionToken()
    assert.notEqual(first.token, second.token)
    assert.match(first.token, /^[\w-]{43}$/)
    assert.equal(first.tokenHash, sha256(first.token))
    assert.equal(b.session.isWellFormedToken(first.token), true)
    assert.equal(b.session.isWellFormedToken("trop-court"), false)
  })
})
