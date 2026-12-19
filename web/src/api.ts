import type { Clash, Guest, Preview, Request, Suggestion, WeddingView } from './types'

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api'

export interface ApiErrorBody {
  error: string
  rows?: { line: number; reason: string }[]
  too_many?: boolean
  clash?: Clash
  version?: number
}

export class ApiError extends Error {
  status: number
  body: ApiErrorBody
  constructor(status: number, body: ApiErrorBody) {
    super(body.error)
    this.status = status
    this.body = body
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, { error: "Couldn't reach Shaadi Planner. Check your connection and try again." })
  }
  const data = await res.json().catch(() => ({ error: 'Something went wrong. Try again.' }))
  if (!res.ok) throw new ApiError(res.status, data as ApiErrorBody)
  return data as T
}

export const api = {
  openSample: () => call<WeddingView>('POST', '/weddings', { sample: true }),
  upload: (csv: string) => call<WeddingView>('POST', '/weddings', { csv }),
  get: (id: string) => call<WeddingView>('GET', `/weddings/${id}`),
  interpret: (w: WeddingView, text: string) =>
    call<{ drafts: Suggestion[] }>('POST', `/weddings/${w.id}/messages`, { text }),
  preview: (w: WeddingView, rules: Request[], held: string[], release: string[]) =>
    call<Preview>('POST', `/weddings/${w.id}/previews`, {
      base_version: w.plan.version, rules, protected: held, release,
    }),
  swap: (w: WeddingView, a: string, b: string) =>
    call<Preview>('POST', `/weddings/${w.id}/previews`, { base_version: w.plan.version, swap: [a, b] }),
  apply: (w: WeddingView, token: string) =>
    call<WeddingView>('POST', `/weddings/${w.id}/apply`, { base_version: w.plan.version, token }),
  undo: (w: WeddingView) =>
    call<WeddingView>('POST', `/weddings/${w.id}/undo`, { base_version: w.plan.version }),
  saveGuest: (w: WeddingView, guest: Guest) => call<WeddingView>('POST', `/weddings/${w.id}/guests`, {
    base_version: w.plan.version, guest: { ...guest, id: guest.id || undefined },
  }),
}
