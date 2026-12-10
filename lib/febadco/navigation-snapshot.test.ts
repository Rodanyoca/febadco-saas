import test from "node:test"
import assert from "node:assert/strict"
// @ts-expect-error Explicit extension required by the Node test runner.
import { createNavigationSnapshot, readNavigationSnapshot, unavailableRedirectUrl, unavailableReturnPath } from "./navigation-snapshot.ts"
import type { Principal } from "./auth/schema.ts"

const secret = "synthetic-navigation-secret-not-for-production-0123456789"
const sessionToken = "synthetic-session-token-value"
const nowSeconds = 1_800_000_000

function makePrincipal(overrides: Partial<Principal["user"]> = {}, blocks: ("AUT-SPT" | "AUT-ADM" | "AUT-COM")[] = ["AUT-SPT"]): Principal {
  return {
    user: {
      id: "00001",
      name: "Utilisateur Test",
      email: "utilisateur@example.invalid",
      passwordHash: "scrypt$synthetic",
      type: "ADMIN",
      superAdmin: false,
      mustChangePassword: false,
      status: "ACTIF",
      version: 1,
      temporaryExpiresAt: "",
      lastLogin: "",
      ...overrides,
    },
    grants: blocks.map((block, index) => ({
      id: `G00${index + 1}`,
      userId: "00001",
      block,
      status: "ACTIF",
      start: "2000-01-01",
      end: "",
    })),
  }
}

test("instantané de navigation : signature valide, liaison session, aucune donnée personnelle", () => {
  const principal = makePrincipal({ superAdmin: false }, ["AUT-SPT"])
  const cookie = createNavigationSnapshot({
    principal,
    sessionToken,
    expires: nowSeconds + 3600,
    secret,
  })
  const decodedPayload = Buffer.from(cookie.split(".")[0], "base64url").toString("utf8")
  assert.ok(!decodedPayload.includes("Utilisateur"))
  assert.ok(!decodedPayload.includes("example.invalid"))
  assert.ok(!decodedPayload.includes("00001"))

  const display = readNavigationSnapshot({ value: cookie, sessionToken, secret, nowSeconds })
  assert.deepEqual(display, { readBlocks: ["AUT-SPT"], superAdmin: false })
})

test("instantané de navigation : altération, autre session, mauvais secret ou expiration refusés", () => {
  const cookie = createNavigationSnapshot({
    principal: makePrincipal({ superAdmin: true }),
    sessionToken,
    expires: nowSeconds + 3600,
    secret,
  })
  assert.equal(readNavigationSnapshot({ value: cookie + "x", sessionToken, secret, nowSeconds }), null)
  assert.equal(readNavigationSnapshot({ value: cookie, sessionToken: "other-session", secret, nowSeconds }), null)
  assert.equal(readNavigationSnapshot({ value: cookie, sessionToken, secret: "other-secret", nowSeconds }), null)
  assert.equal(readNavigationSnapshot({ value: cookie, sessionToken, secret, nowSeconds: nowSeconds + 3600 }), null)
  assert.equal(readNavigationSnapshot({ value: "a".repeat(1600), sessionToken, secret, nowSeconds }), null)
})

test("instantané de navigation : superAdmin incohérent avec VIEWER ou activation en attente refusé", () => {
  const viewerSuper = createNavigationSnapshot({
    principal: makePrincipal({ type: "VIEWER", superAdmin: true }, ["AUT-SPT"]),
    sessionToken,
    expires: nowSeconds + 3600,
    secret,
  })
  assert.deepEqual(readNavigationSnapshot({ value: viewerSuper, sessionToken, secret, nowSeconds }), {
    readBlocks: ["AUT-ADM", "AUT-SPT", "AUT-COM"],
    superAdmin: false,
  })

  const pendingActivation = createNavigationSnapshot({
    principal: makePrincipal({ superAdmin: true, mustChangePassword: true }, ["AUT-SPT"]),
    sessionToken,
    expires: nowSeconds + 3600,
    secret,
  })
  assert.deepEqual(readNavigationSnapshot({ value: pendingActivation, sessionToken, secret, nowSeconds }), {
    readBlocks: [],
    superAdmin: false,
  })
})

test("destination de retour indisponible : routes internes FEBADCO uniquement", () => {
  assert.equal(unavailableReturnPath("/"), "/")
  assert.equal(unavailableReturnPath("/athletes"), "/athletes")
  assert.equal(unavailableReturnPath("/athletes?statut=ACTIF"), "/athletes?statut=ACTIF")
  assert.equal(unavailableReturnPath("/ligues/01"), "/ligues/01")
  assert.equal(unavailableReturnPath("/mon-compte"), "/mon-compte")

  // Rejets de sécurité et hors périmètre
  assert.equal(unavailableReturnPath("https://evil.invalid/athletes"), "/")
  assert.equal(unavailableReturnPath("//evil.invalid/athletes"), "/")
  assert.equal(unavailableReturnPath("/athletes\\evil"), "/")
  assert.equal(unavailableReturnPath("/athletes\r\nSet-Cookie: x=1"), "/")
  assert.equal(unavailableReturnPath("/login"), "/")
  assert.equal(unavailableReturnPath("/service-indisponible"), "/")
  assert.equal(unavailableReturnPath("/api/auth/me"), "/")
  assert.equal(unavailableReturnPath("/route-inconnue"), "/")
  assert.equal(unavailableReturnPath(["/athletes", "/ligues"]), "/")
  assert.equal(unavailableReturnPath(undefined), "/")

  assert.equal(unavailableRedirectUrl("/athletes", "?statut=ACTIF"), "/service-indisponible?retour=%2Fathletes%3Fstatut%3DACTIF")
  assert.equal(unavailableRedirectUrl("/api/febadco/actors/athletes/01"), "/service-indisponible?retour=%2F")
})
