// Offline-first sync: state is cached in IndexedDB per user; every mutation is queued in
// the outbox and flushed to the server (debounced). Pulls merge server rows with any
// still-pending local changes so nothing typed offline is lost.

import { seedEverything, seedTags } from '../catalog/seed'
import type { RowMap, Settings, TableName, Tables } from '../domain/types'
import { api, CloudError, isLocalMode, speakFor, type Me } from '../lib/cloud'
import { kv, local } from '../lib/kv'
import {
  DEFAULT_SETTINGS, emptyTables, hydrate, onDirty, put, useStore,
  type OutboxEntry, type State,
} from './store'

/** FK order: parents before children. */
const TABLES: TableName[] = ['categories', 'lists', 'sections', 'items', 'tags', 'trips', 'shopping_items', 'rules']

const cacheKey = (uid: string) => `state:${uid}`

interface Cache {
  t: Tables
  settings: Settings
  outbox: Record<string, OutboxEntry>
}

// ─── persistence ──────────────────────────────────────────────
let persistTimer: number | undefined
useStore.subscribe((s, prev) => {
  if (!s.userId || s.status !== 'ready') return
  if (s.t === prev.t && s.settings === prev.settings && s.outbox === prev.outbox && prev.status === 'ready') return
  clearTimeout(persistTimer)
  const uid = s.userId
  persistTimer = window.setTimeout(() => {
    const cur = useStore.getState()
    if (cur.userId !== uid) return
    void kv.set(cacheKey(uid), { t: cur.t, settings: cur.settings, outbox: cur.outbox } satisfies Cache)
  }, 400)
})

// ─── flush ────────────────────────────────────────────────────
let flushTimer: number | undefined
let flushing: Promise<void> | null = null

function setSync(p: Partial<State['sync']>) {
  useStore.setState((s) => ({ sync: { ...s.sync, ...p } }))
}

onDirty(() => {
  if (isLocalMode) {
    // nothing to sync to — keep the outbox empty
    useStore.setState({ outbox: {} })
    return
  }
  clearTimeout(flushTimer)
  flushTimer = window.setTimeout(() => void flush(), 700)
})

window.addEventListener('online', () => void syncNow())
window.addEventListener('offline', () => setSync({ state: 'offline' }))

export function flush(): Promise<void> {
  if (flushing) return flushing.then(() => (Object.keys(useStore.getState().outbox).length ? flush() : undefined))
  flushing = doFlush().finally(() => (flushing = null))
  return flushing
}

/** Hosts cap one request at about 4 MB, and photos live in the rows. */
const BATCH = 1_500_000

interface Batch {
  settings?: object
  upserts: Partial<Record<TableName, object[]>>
  deletes: Partial<Record<TableName, string[]>>
}

/** Splits the waiting changes into requests: settings and additions first (parents before children), deletions last. */
function batches(entries: [string, OutboxEntry][], s: State): Batch[] {
  const fresh = (): Batch => ({ upserts: {}, deletes: {} })
  const out = [fresh()]
  let size = 0
  if (entries.some(([, e]) => e.table === 'settings')) {
    const { user_id: _u, seeded: _s, ...rest } = s.settings
    out[0].settings = rest
  }
  for (const table of TABLES) {
    for (const [, e] of entries) {
      const row = e.table === table && e.op === 'upsert' ? s.t[table][e.id] : undefined
      if (!row) continue
      const bytes = JSON.stringify(row).length
      if (size && size + bytes > BATCH) {
        out.push(fresh())
        size = 0
      }
      size += bytes
      ;(out[out.length - 1].upserts[table] ??= []).push(row)
    }
  }
  for (const [, e] of entries) if (e.op === 'delete' && e.table !== 'settings') (out[out.length - 1].deletes[e.table] ??= []).push(e.id)
  return out
}

async function doFlush() {
  const s = useStore.getState()
  if (isLocalMode || !s.userId) return
  const entries = Object.entries(s.outbox)
  if (!entries.length) return
  if (!navigator.onLine) return setSync({ state: 'offline' })
  setSync({ state: 'syncing', error: null })
  try {
    for (const b of batches(entries, s)) await api('POST', '/api/data', b)
    // clear exactly what we sent (unless it was modified again meanwhile)
    useStore.setState((cur) => {
      const outbox = { ...cur.outbox }
      for (const [k, e] of entries) if (outbox[k]?.v === e.v) delete outbox[k]
      return { outbox }
    })
    setSync({ state: 'idle', lastAt: new Date().toISOString() })
  } catch (err) {
    if (signedOutBy(err)) return
    console.error('sync flush failed', err)
    failed(err)
    clearTimeout(flushTimer)
    flushTimer = window.setTimeout(() => void flush(), 15000)
  }
}

function failed(err: unknown) {
  const offline = !navigator.onLine || (err instanceof CloudError && err.status === 0)
  setSync({ state: offline ? 'offline' : 'error', error: (err as Error).message ?? String(err) })
}

/** The session ended (old, or signed out on another device). Back to the sign-in screen; waiting changes stay on this device
 *  and are sent after signing in again. */
function signedOutBy(err: unknown): boolean {
  if (!(err instanceof CloudError) || err.status !== 401) return false
  void showSignIn()
  return true
}

// ─── pull ─────────────────────────────────────────────────────
interface Snapshot {
  settings?: Settings | null
  isOwner?: boolean
  tables: Partial<Record<TableName, object[]>>
  next: string | null
}

function numify<T extends object>(r: T): T {
  // numeric columns come back as strings
  const o = r as Record<string, unknown>
  for (const k of ['price', 'weight_oz']) if (typeof o[k] === 'string') o[k] = Number(o[k])
  return r
}

export async function pull(): Promise<{ empty: boolean }> {
  if (isLocalMode) return { empty: false }
  const first = await api<Snapshot>('GET', '/api/data')
  const items = first.tables.items ?? []
  for (let next = first.next; next; ) {
    const page = await api<Snapshot>('GET', `/api/data?after=${next}`)
    items.push(...(page.tables.items ?? []))
    next = page.next
  }

  const s = useStore.getState()
  const t = emptyTables()
  for (const table of TABLES) {
    const tbl = t[table] as Record<string, object>
    for (const r of (table === 'items' ? items : first.tables[table] ?? []) as RowMap[typeof table][]) tbl[r.id] = numify(r)
  }
  // re-apply pending local changes on top of the server snapshot
  for (const e of Object.values(s.outbox)) {
    if (e.table === 'settings') continue
    const tbl = t[e.table] as Record<string, object>
    if (e.op === 'delete') delete tbl[e.id]
    else if (s.t[e.table][e.id]) tbl[e.id] = s.t[e.table][e.id]
  }
  const pendingSettings = Object.values(s.outbox).some((e) => e.table === 'settings')
  hydrate(t, pendingSettings || !first.settings ? s.settings : { ...DEFAULT_SETTINGS, ...first.settings })
  useStore.setState({ isOwner: !!first.isOwner })
  setSync({ state: 'idle', lastAt: new Date().toISOString(), error: null })
  return { empty: !(first.tables.lists ?? []).length }
}

export async function syncNow() {
  if (isLocalMode || !useStore.getState().userId) return
  try {
    await flush()
    if (Object.keys(useStore.getState().outbox).length) return
    setSync({ state: 'syncing' })
    const { empty } = await pull()
    if (empty) await maybeSeed()
  } catch (err) {
    if (!signedOutBy(err)) failed(err)
  }
}

// ─── session lifecycle ────────────────────────────────────────
/** Seed starter lists once per account. The DB claim makes this safe when several
 *  tabs or devices sign in at the same moment — only the first caller seeds. */
async function maybeSeed() {
  if (isLocalMode) return seedAll()
  if (Object.keys(useStore.getState().outbox).length) return
  if ((await api<{ seed: boolean }>('POST', '/api/seed', {})).seed) seedAll()
}

function seedAll() {
  const rows = seedEverything()
  put('categories', rows.categories)
  put('lists', rows.lists)
  put('sections', rows.sections)
  put('items', rows.items)
  // on the server the built-in tags come with the account
  if (isLocalMode) put('tags', seedTags())
}

/** Fill in fields that caches written by older versions don't have. */
function upgradeCache(t: Tables): Tables {
  const out = { ...emptyTables(), ...t }
  const items: Tables['items'] = {}
  for (const [id, i] of Object.entries(out.items)) items[id] = i.tag_ids ? i : { ...i, tag_ids: [] }
  return { ...out, items }
}

async function openAccount(userId: string, email: string | null) {
  speakFor(isLocalMode ? null : userId)
  const cached = await kv.get<Cache>(cacheKey(userId))
  useStore.setState({
    userId, email, isOwner: false,
    t: cached ? upgradeCache(cached.t) : emptyTables(),
    settings: cached?.settings ?? DEFAULT_SETTINGS,
    outbox: cached?.outbox ?? {},
    status: cached ? 'ready' : 'loading',
  })

  if (isLocalMode) {
    if (!cached) seedAll()
    else if (!Object.keys(useStore.getState().t.tags).length) put('tags', seedTags())
    useStore.setState({ status: 'ready' })
    return
  }

  try {
    await flush()
    if (useStore.getState().userId !== userId) return
    const { empty } = await pull()
    if (empty) await maybeSeed()
  } catch (err) {
    if (signedOutBy(err)) return
    console.error('initial sync failed', err)
    failed(err)
    // Nothing saved on this device yet: an empty app would look like lost gear, and its starting settings would overwrite the
    // real ones. Keep the opening screen up and try again.
    if (!cached) {
      setTimeout(() => {
        const s = useStore.getState()
        if (s.userId === userId && s.status === 'loading') void openAccount(userId, email)
      }, 5000)
      return
    }
  }
  if (useStore.getState().userId === userId) useStore.setState({ status: 'ready' })
}

/** Who was signed in on this device, so Kitted opens without a connection too. */
const ME = 'kitted:me'

/** Asks the server who is signed in, and opens their gear. Used after every way of signing in. */
export async function enter() {
  const me = await api<Me>('GET', '/api/me')
  local.set(ME, me)
  await openAccount(me.id, me.email)
}

async function showSignIn() {
  // let the last changes reach the cache first: the timer above would skip them once nobody is signed in
  const s = useStore.getState()
  if (s.userId && s.status === 'ready') await kv.set(cacheKey(s.userId), { t: s.t, settings: s.settings, outbox: s.outbox } satisfies Cache)
  speakFor(null)
  local.set(ME, null)
  useStore.setState({ status: 'signedOut', userId: null, email: null, isOwner: false, t: emptyTables(), outbox: {} })
}

export function startSession() {
  if (isLocalMode) {
    void openAccount('local', null)
    return
  }
  // an invite or reset link always shows its own screen
  if (/^#(join|reset|setup)\b/.test(window.location.hash)) return void useStore.setState({ status: 'signedOut' })
  const me = local.get<Me | null>(ME, null)
  if (me) void openAccount(me.id, me.email)
  else enter().catch(() => void showSignIn())
}

/** Leaves this device clean. Throws when the server can't be reached, because then the session would still be open. */
export async function signOut() {
  const uid = useStore.getState().userId
  if (Object.keys(useStore.getState().outbox).length) await flush()
  if (Object.keys(useStore.getState().outbox).length) throw new Error('Some changes haven’t synced yet. Connect first, so nothing gets lost.')
  await api('POST', '/api/auth/sign-out', {})
  await forget(uid)
}

export async function forget(uid: string | null) {
  await showSignIn()
  if (uid) await kv.del(cacheKey(uid))
}
