export type AuthDiagnostic = { stage: string; category: string; upstreamStatus?: number }

// Never retain a Google error, URL, request body, header, account or credential.
export function authDiagnostic(error: unknown, stage: string): AuthDiagnostic {
  const record = error && typeof error === "object" ? error as Record<string, unknown> : {}
  const response = record.response && typeof record.response === "object" ? record.response as Record<string, unknown> : {}
  const upstreamStatus = typeof response.status === "number" ? response.status : typeof record.code === "number" ? record.code : undefined
  if (upstreamStatus && Number.isInteger(upstreamStatus) && upstreamStatus >= 400 && upstreamStatus <= 599) return { stage, category: "UPSTREAM_HTTP", upstreamStatus }
  if (typeof record.code === "string" && ["ETIMEDOUT", "ECONNRESET", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EACCES"].includes(record.code)) return { stage, category: record.code }
  if (typeof record.message === "string" && /^AUTH_[A-Z_]{1,40}$/.test(record.message)) return { stage, category: record.message }
  if (record.message === "Password verification busy") return { stage, category: "PASSWORD_BUSY" }
  return { stage, category: "UNCLASSIFIED" }
}
