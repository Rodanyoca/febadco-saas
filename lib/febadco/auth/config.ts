export function authConfiguration(source: Record<string, string | undefined> = process.env) {
  const secret = source.AUTH_SECRET || source.AUTH_SESSION_SECRET || source.SESSION_SECRET || ""
  const ids = [...new Set([source.FEBADCO_USERS_SPREADSHEET_ID, source.FEBADCO_UTILISATEURS_SPREADSHEET_ID].map(value => value?.trim()).filter(Boolean))]
  if (secret.length < 32 || ids.length !== 1) throw new Error("AUTH_CONFIGURATION_INVALID")
  return { secret, spreadsheetId: ids[0]! }
}
