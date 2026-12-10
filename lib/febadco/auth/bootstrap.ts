import { randomBytes, randomUUID } from "node:crypto"
// @ts-expect-error Explicit extension required by the Node test runner.
import { directory } from "./schema.ts"
import type { AuthStore } from "./schema.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { hashPassword } from "./password.ts"

export async function prepareFirstAdmin(store: AuthStore, name: string, email: string) {
  email = email.trim().toLowerCase(); name = name.trim()
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || email.length > 254) throw new Error("BOOTSTRAP_INPUT_INVALID")
  if ((await directory(store)).users.length) throw new Error("BOOTSTRAP_ALREADY_INITIALIZED")
  const password = randomBytes(24).toString("base64url"), id = `USR-${randomUUID()}`, expires = new Date(Date.now() + 24 * 3600000).toISOString()
  const row = { id_user: id, nom_complet: name, email, password_hash: await hashPassword(password), type_user: "ADMIN", est_super_admin: "TRUE", doit_changer_mot_de_passe: "TRUE", statut: "ACTIF", date_creation: new Date().toISOString(), date_modification_mot_de_passe: "", derniere_connexion: "", session_version: "1", date_expiration_acces_temporaire: expires }
  return { row, password, expires }
}
export async function commitFirstAdmin(store: AuthStore, prepared: Awaited<ReturnType<typeof prepareFirstAdmin>>) {
  if ((await directory(store)).users.length) throw new Error("BOOTSTRAP_ALREADY_INITIALIZED")
  await store.append("USERS", prepared.row)
  const confirmed = (await directory(store)).users
  if (confirmed.length !== 1 || confirmed[0].id !== prepared.row.id_user || confirmed[0].passwordHash !== prepared.row.password_hash) throw new Error("BOOTSTRAP_UNCONFIRMED")
  await store.append("JOURNAL_OPERATIONS", { id_operation: `OP-${randomUUID()}`, id_user: prepared.row.id_user, action: "BOOTSTRAP_SUPER_ADMIN", type_objet: "USER", id_objet: prepared.row.id_user, date_operation: new Date().toISOString(), resultat: "SUCCES", request_id: randomUUID(), details_non_sensibles: "" })
}
