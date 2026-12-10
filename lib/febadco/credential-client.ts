export type GoogleCredentials = { email: string; privateKey: string }

// Reuse only the authenticated API client/token, never workbook data.
export function createCredentialClient<T>(credentials: () => GoogleCredentials, create: (config: GoogleCredentials) => Promise<T>) {
  let current: { config: GoogleCredentials; promise: Promise<T> } | undefined
  return () => {
    const config = credentials()
    if (current && current.config.email === config.email && current.config.privateKey === config.privateKey) return current.promise
    const promise = Promise.resolve().then(() => create(config)).catch(error => {
      if (current?.promise === promise) current = undefined
      throw error
    })
    current = { config, promise }
    return promise
  }
}
