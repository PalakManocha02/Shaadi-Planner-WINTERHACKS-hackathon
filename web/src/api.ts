import type { Clash, FamilyRequest, Guest, HallDraft, HallSpec, MessageReading, Preview, Request, Role, Table, WeddingView } from './types'

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api'

/** Who is looking: the planner, or one family. Sent with every call; the server filters what a family sees. */
let viewAs: Role = (['bride', 'groom'] as const).find(r => r === sessionStorage.getItem('view-as')) ?? 'planner'
export const getViewAs = () => viewAs
export function setViewAs(role: Role) {
  viewAs = role
  sessionStorage.setItem('view-as', role)
}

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
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(viewAs !== 'planner' ? { 'X-Shaadi-View': viewAs } : {}),
      },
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
  openSample: (hall?: HallSpec) => call<WeddingView>('POST', '/weddings', { sample: true, hall }),
  upload: (csv: string, hall?: HallSpec) => call<WeddingView>('POST', '/weddings', { csv, hall }),
  previewHall: (hall: HallSpec) => call<{ tables: Table[]; seats: number }>('POST', '/halls/preview', { hall }),
  readHall: (photos: string[]) => call<HallDraft>('POST', '/halls/read', { photos }),
  get: (id: string) => call<WeddingView>('GET', `/weddings/${id}`),
  interpret: (w: WeddingView, text: string) =>
    call<MessageReading>('POST', `/weddings/${w.id}/messages`, { text }),
  preview: (w: WeddingView, rules: Request[], held: string[], release: string[]) =>
    call<Preview>('POST', `/weddings/${w.id}/previews`, {
      base_version: w.plan.version, rules, protected: held, release,
    }),
  swap: (w: WeddingView, a: string, b: string) =>
    call<Preview>('POST', `/weddings/${w.id}/previews`, { base_version: w.plan.version, swap: [a, b] }),
  apply: (w: WeddingView, token: string, requestId?: string) =>
    call<WeddingView>('POST', `/weddings/${w.id}/apply`, { base_version: w.plan.version, token, request_id: requestId }),
  requests: (id: string) => call<{ requests: FamilyRequest[] }>('GET', `/weddings/${id}/requests`),
  sendRequest: (id: string, text: string) => call<{ requests: FamilyRequest[] }>('POST', `/weddings/${id}/requests`, { text }),
  declineRequest: (id: string, rid: string) =>
    call<{ requests: FamilyRequest[] }>('POST', `/weddings/${id}/requests/${rid}/decline`, {}),
  undo: (w: WeddingView) =>
    call<WeddingView>('POST', `/weddings/${w.id}/undo`, { base_version: w.plan.version }),
  saveGuest: (w: WeddingView, guest: Guest) => call<WeddingView>('POST', `/weddings/${w.id}/guests`, {
    base_version: w.plan.version, guest: { ...guest, id: guest.id || undefined },
  }),
}
