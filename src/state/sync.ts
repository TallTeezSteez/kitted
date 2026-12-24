// Offline-first sync: state is cached in IndexedDB per user; every mutation is queued in
// the outbox and flushed to Supabase (debounced). Pulls merge server rows with any
// still-pending local changes so nothing typed offline is lost.

import { seedEverything, seedTags } from '../catalog/seed'
import type { RowMap, Settings, TableName, Tables } from '../domain/types'
import { kv } from '../lib/kv'
import { isLocalMode, supabase } from '../lib/supabase'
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
  if (s.t === prev.t && s.settings === prev.settings && s.outbox === prev.outbox) return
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

function serialize(row: object, uid: string) {
  return { ...row, user_id: uid }
}

export function flush(): Promise<void> {
  if (flushing) return flushing.then(() => (Object.keys(useStore.getState().outbox).length ? flush() : undefined))
  flushing = doFlush().finally(() => (flushing = null))
  return flushing
}

async function doFlush() {
  const s = useStore.getState()
  const uid = s.userId
  if (!supabase || !uid || uid === 'local') return
  const entries = Object.entries(s.outbox)
  if (!entries.length) return
  if (!navigator.onLine) return setSync({ state: 'offline' })
  setSync({ state: 'syncing', error: null })
  try {
    // settings
    const st = entries.find(([, e]) => e.table === 'settings')
    if (st) {
      const { user_id: _u, seeded: _s, ...rest } = s.settings
      const { error } = await supabase.from('settings').upsert(serialize(rest, uid))
      if (error) throw error
    }
    // upserts, parents first
    for (const table of TABLES) {
      const rows = entries
        .filter(([, e]) => e.table === table && e.op === 'upsert')
        .map(([, e]) => s.t[table][e.id])
        .filter(Boolean)
        .map((r) => serialize(r, uid))
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await supabase.from(table).upsert(rows.slice(i, i + 200))
        if (error) throw error
      }
    }
    // deletes, children first
    for (const table of [...TABLES].reverse()) {
      const ids = entries.filter(([, e]) => e.table === table && e.op === 'delete').map(([, e]) => e.id)
      for (let i = 0; i < ids.length; i += 200) {
        const { error } = await supabase.from(table).delete().in('id', ids.slice(i, i + 200))
        if (error) throw error
      }
    }
    // clear exactly what we sent (unless it was modified again meanwhile)
    useStore.setState((cur) => {
      const outbox = { ...cur.outbox }
      for (const [k, e] of entries) if (outbox[k]?.v === e.v) delete outbox[k]
      return { outbox }
    })
    setSync({ state: 'idle', lastAt: new Date().toISOString() })
  } catch (err) {
    console.error('sync flush failed', err)
    setSync({ state: navigator.onLine ? 'error' : 'offline', error: (err as Error).message ?? String(err) })
    clearTimeout(flushTimer)
    flushTimer = window.setTimeout(() => void flush(), 15000)
  }
}

// ─── pull ─────────────────────────────────────────────────────
async function fetchAll<T>(table: string): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase!.from(table).select('*').range(from, from + 999)
    if (error) throw error
    out.push(...(data as T[]))
    if (!data || data.length < 1000) return out
  }
}

function stripUser<T extends object>(r: T): T {
  const { user_id: _u, ...rest } = r as T & { user_id?: string }
  return rest as T
}

function numify<T extends object>(r: T): T {
  // numeric columns come back as strings from PostgREST
  const o = r as Record<string, unknown>
  for (const k of ['price', 'weight_oz']) if (typeof o[k] === 'string') o[k] = Number(o[k])
  return r
}

export async function pull(): Promise<{ empty: boolean }> {
  if (!supabase) return { empty: false }
  const results = await Promise.all(TABLES.map((t) => fetchAll<RowMap[typeof t]>(t)))
  const { data: settingsRow, error: se } = await supabase.from('settings').select('*').maybeSingle()
  if (se) throw se

  const s = useStore.getState()
  const t = emptyTables()
  TABLES.forEach((table, i) => {
    const tbl = t[table] as Record<string, object>
    for (const r of results[i]) tbl[(r as { id: string }).id] = numify(stripUser(r))
  })
  // re-apply pending local changes on top of the server snapshot
  for (const e of Object.values(s.outbox)) {
    if (e.table === 'settings') continue
    const tbl = t[e.table] as Record<string, object>
    if (e.op === 'delete') delete tbl[e.id]
    else if (s.t[e.table][e.id]) tbl[e.id] = s.t[e.table][e.id]
  }
  const pendingSettings = Object.values(s.outbox).some((e) => e.table === 'settings')
  let settings: Settings
  if (pendingSettings) settings = s.settings
  else if (settingsRow) settings = { ...DEFAULT_SETTINGS, ...stripUser(settingsRow as Settings) }
  else {
    // trigger should have created it; create now if not
    const { data } = await supabase.from('settings').insert({}).select().maybeSingle()
    settings = { ...DEFAULT_SETTINGS, ...(data ? stripUser(data as Settings) : {}) }
  }
  hydrate(t, settings)
  setSync({ state: 'idle', lastAt: new Date().toISOString(), error: null })
  return { empty: results[TABLES.indexOf('lists')].length === 0 }
}

export async function syncNow() {
  if (!supabase || !useStore.getState().userId) return
  try {
    await flush()
    if (Object.keys(useStore.getState().outbox).length) return
    setSync({ state: 'syncing' })
    const { empty } = await pull()
    if (empty) await maybeSeed()
  } catch (err) {
    setSync({ state: navigator.onLine ? 'error' : 'offline', error: (err as Error).message })
  }
}

// ─── session lifecycle ────────────────────────────────────────
/** Seed starter lists once per account. The DB claim makes this safe when several
 *  tabs or devices sign in at the same moment — only the first caller seeds. */
async function maybeSeed() {
  if (!supabase) return seedAll()
  if (Object.keys(useStore.getState().outbox).length) return
  const { data, error } = await supabase.rpc('claim_seed')
  if (error) throw error
  if (data === true) seedAll()
}

function seedAll() {
  const rows = seedEverything()
  put('categories', rows.categories)
  put('lists', rows.lists)
  put('sections', rows.sections)
  put('items', rows.items)
  // on Supabase the built-in tags come from the signup trigger
  if (!supabase) put('tags', seedTags())
}

/** Fill in fields that caches written by older versions don't have. */
function upgradeCache(t: Tables): Tables {
  const out = { ...emptyTables(), ...t }
  const items: Tables['items'] = {}
  for (const [id, i] of Object.entries(out.items)) items[id] = i.tag_ids ? i : { ...i, tag_ids: [] }
  return { ...out, items }
}

async function openAccount(userId: string, email: string | null) {
  const cached = await kv.get<Cache>(cacheKey(userId))
  useStore.setState({
    userId, email, isOwner: false,
    t: cached ? upgradeCache(cached.t) : emptyTables(),
    settings: cached?.settings ?? DEFAULT_SETTINGS,
    outbox: cached?.outbox ?? {},
    status: cached ? 'ready' : 'loading',
  })

  if (!supabase) {
    if (!cached) seedAll()
    else if (!Object.keys(useStore.getState().t.tags).length) put('tags', seedTags())
    useStore.setState({ status: 'ready' })
    return
  }

  try {
    await flush()
    const { empty } = await pull()
    if (empty) await maybeSeed()
    const { data } = await supabase.from('app_owners').select('user_id').maybeSingle()
    useStore.setState({ isOwner: !!data })
  } catch (err) {
    // first open while offline shows an empty app; the next successful sync seeds it
    console.error('initial sync failed', err)
    setSync({ state: navigator.onLine ? 'error' : 'offline', error: (err as Error).message })
  }
  useStore.setState({ status: 'ready' })
}

export function startSession() {
  if (!supabase) {
    void openAccount('local', null)
    return
  }
  let current: string | null | undefined // undefined = no auth event seen yet
  supabase.auth.onAuthStateChange((_event, session) => {
    const uid = session?.user.id ?? null
    if (uid === current) return
    current = uid
    // defer: calling supabase from inside this callback can deadlock the auth lock
    if (uid) setTimeout(() => void openAccount(uid, session!.user.email ?? null), 0)
    else useStore.setState({ status: 'signedOut', userId: null, email: null, t: emptyTables(), outbox: {} })
  })
}

export async function signOut() {
  const uid = useStore.getState().userId
  if (Object.keys(useStore.getState().outbox).length) await flush().catch(() => {})
  if (uid) await kv.del(cacheKey(uid))
  await supabase?.auth.signOut()
}
