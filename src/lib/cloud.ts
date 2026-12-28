// The one way to talk to Kitted's own server (server/app.ts).

/** No account and no server: data lives only in this browser (UI work, or a demo). */
export const isLocalMode = import.meta.env.VITE_LOCAL_ONLY === '1'

export class CloudError extends Error {
  /** 0 = the server couldn't be reached */
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Whose data this tab shows. The server refuses a call when someone else signed in meanwhile in another tab. */
let user: string | null = null
export const speakFor = (id: string | null) => {
  user = id
}

export async function api<T = unknown>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method,
      cache: 'no-store',
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(user ? { 'x-kitted-user': user } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new CloudError(0, 'Can’t reach the server. Check your connection.')
  }
  const out = (await res.json().catch(() => null)) as (T & { error?: string; message?: string }) | null
  if (!res.ok) throw new CloudError(res.status, res.status === 429 ? 'Too many tries. Wait a few minutes.' : out?.error ?? out?.message ?? `The server said no (${res.status})`)
  return out as T
}

export interface Me {
  id: string
  email: string
}
export interface Person extends Me {
  created: string
  owner: boolean
}

/** Signs in. Someone from before the move has no account here yet: then their gear is brought over first. */
export async function signIn(email: string, password: string, onMove: () => void): Promise<Record<string, number> | null> {
  try {
    await api('POST', '/api/auth/sign-in/email', { email, password })
    return null
  } catch (e) {
    if (!(e instanceof CloudError) || e.status !== 401) throw e
    const { canMove } = await api<{ canMove: boolean }>('GET', '/api/config')
    if (!canMove) throw new CloudError(401, 'That email and password don’t match')
    onMove()
    return (await api<{ moved: Record<string, number> }>('POST', '/api/move', { email, password })).moved
  }
}
