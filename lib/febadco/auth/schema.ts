export const schemas = {
  USERS: ["id_user", "nom_complet", "email", "password_hash", "type_user", "est_super_admin", "doit_changer_mot_de_passe", "statut", "date_creation", "date_modification_mot_de_passe", "derniere_connexion", "session_version", "date_expiration_acces_temporaire"],
  USER_AUTORISATIONS: ["id_user_autorisation", "id_user", "id_bloc_autorisation", "statut", "date_debut", "date_fin"],
  AUTH_TENTATIVES: ["id_tentative", "identifiant_hash", "ip_hash", "date_tentative", "resultat", "request_id"],
  JOURNAL_OPERATIONS: ["id_operation", "id_user", "action", "type_objet", "id_objet", "date_operation", "resultat", "request_id", "details_non_sensibles"],
} as const
export type AuthSheet = keyof typeof schemas
export type AuthRow = Record<string, string>
export type AuthTable = { headers: string[]; rows: AuthRow[] }
export type AuthStore = {
  read(names: AuthSheet[]): Promise<Partial<Record<AuthSheet, AuthTable>>>
  append(name: AuthSheet, row: AuthRow): Promise<void>
  updateUser(id: string, values: AuthRow, expected?: AuthRow): Promise<void>
}
export type AuthBlock = "AUT-ADM" | "AUT-SPT" | "AUT-COM"
export type User = {
  id: string; name: string; email: string; passwordHash: string; type: "ADMIN" | "VIEWER";
  superAdmin: boolean; mustChangePassword: boolean; status: "ACTIF" | "INACTIF" | "BLOQUE";
  version: number; temporaryExpiresAt: string; lastLogin: string
}
export type Grant = { userId: string; block: AuthBlock; status: string; start: string; end: string }
export type Principal = { user: User; grants: Grant[] }

export function authTable(name: AuthSheet, matrix: unknown[][]): AuthTable {
  const headers = (matrix[0] || []).map(value => String(value ?? "").trim())
  const present = headers.filter(Boolean), expected: readonly string[] = schemas[name]
  if (present.length !== expected.length || new Set(present).size !== present.length || present.some(header => !expected.includes(header))) throw new Error("AUTH_SCHEMA_INVALID")
  const cell = (value: unknown) => typeof value === "boolean" ? String(value).toUpperCase() : String(value ?? "")
  return { headers, rows: matrix.slice(1).filter(row => row.some(value => cell(value).trim())).map(row => Object.fromEntries(headers.flatMap((header, i) => header ? [[header, cell(row[i])]] : []))) }
}

const bool = (value: string) => {
  if (value !== "TRUE" && value !== "FALSE") throw new Error("AUTH_USER_INVALID")
  return value === "TRUE"
}
export function parseUsers(table: AuthTable): User[] {
  const ids = new Set<string>(), emails = new Set<string>()
  return table.rows.map(row => {
    const id = row.id_user.trim(), email = row.email.trim().toLowerCase(), name = row.nom_complet.trim(), version = Number(row.session_version)
    if (!id || !name || !/^\S+@\S+\.\S+$/.test(email) || ids.has(id) || emails.has(email) || !["ADMIN", "VIEWER"].includes(row.type_user) || !["ACTIF", "INACTIF", "BLOQUE"].includes(row.statut) || !Number.isSafeInteger(version) || version < 1) throw new Error("AUTH_USER_INVALID")
    for (const field of ["date_creation", "date_modification_mot_de_passe", "derniere_connexion", "date_expiration_acces_temporaire"]) if (row[field] && !Number.isFinite(Date.parse(row[field]))) throw new Error("AUTH_USER_INVALID")
    ids.add(id); emails.add(email)
    return { id, name, email, version, passwordHash: row.password_hash, type: row.type_user as User["type"], status: row.statut as User["status"], superAdmin: bool(row.est_super_admin), mustChangePassword: bool(row.doit_changer_mot_de_passe), temporaryExpiresAt: row.date_expiration_acces_temporaire, lastLogin: row.derniere_connexion }
  })
}
function calendar(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + "T00:00:00Z")
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}
export function parseGrants(table: AuthTable): Grant[] {
  const ids = new Set<string>()
  return table.rows.map(row => {
    if (!row.id_user_autorisation || ids.has(row.id_user_autorisation) || !row.id_user || !["AUT-ADM", "AUT-SPT", "AUT-COM"].includes(row.id_bloc_autorisation) || !["ACTIF", "INACTIF"].includes(row.statut) || !calendar(row.date_debut) || (row.date_fin && (!calendar(row.date_fin) || row.date_fin < row.date_debut))) throw new Error("AUTH_GRANT_INVALID")
    ids.add(row.id_user_autorisation)
    return { userId: row.id_user, block: row.id_bloc_autorisation as AuthBlock, status: row.statut, start: row.date_debut, end: row.date_fin }
  })
}

export async function directory(store: AuthStore): Promise<{ users: User[]; grants: Grant[] }> {
  const tables = await store.read(["USERS", "USER_AUTORISATIONS"])
  if (!tables.USERS || !tables.USER_AUTORISATIONS) throw new Error("AUTH_SOURCE_UNAVAILABLE")
  return { users: parseUsers(tables.USERS), grants: parseGrants(tables.USER_AUTORISATIONS) }
}
