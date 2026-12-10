import type { Matrix } from "./read-client.ts"
import type { AthleteEditBook } from "./athlete-edit.ts"

export type PageRead = (book: AthleteEditBook, ranges: string[]) => Promise<Record<string, Matrix>>

// Lifetime: a single authorized page render. Never use for a mutation or share globally.
export function createPageReadScope(source: PageRead): PageRead {
  const books = new Map<AthleteEditBook, Map<string, Promise<Matrix>>>()
  const queues = new Map<AthleteEditBook, Map<string, { resolve(value: Matrix): void; reject(error: unknown): void }>>()
  return async (book, ranges) => {
    let cached = books.get(book)
    if (!cached) { cached = new Map(); books.set(book, cached) }
    const pending = ranges.map(range => {
      const existing = cached!.get(range)
      if (existing) return existing
      let queue = queues.get(book)
      if (!queue) {
        queue = new Map(); queues.set(book, queue)
        const batch = queue, cache = cached!
        queueMicrotask(async () => {
          queues.delete(book)
          const requested = [...batch.keys()]
          try {
            const data = await source(book, requested)
            if (requested.some(key => !Array.isArray(data[key]))) throw new Error("SOURCE_INCOMPLETE")
            for (const [key, waiting] of batch) waiting.resolve(data[key])
          } catch (error) {
            for (const [key, waiting] of batch) { cache.delete(key); waiting.reject(error) }
          }
        })
      }
      const work = new Promise<Matrix>((resolve, reject) => queue!.set(range, { resolve, reject }))
      cached!.set(range, work)
      return work
    })
    const matrices = await Promise.all(pending)
    return Object.fromEntries(ranges.map((range, index) => [range, matrices[index]]))
  }
}
