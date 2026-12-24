// Central store. All data mutations go through put / patch / remove / patchSettings,
// which update state AND enqueue the change in the outbox for cloud sync.

import { create } from 'zustand'
import type { RowMap, Settings, TableName, Tables } from '../domain/types'

export type OutboxKey = `${TableName | 'settings'}:${string}`
export interface OutboxEntry {
  table: TableName | 'settings'
  id: string
  op: 'upsert' | 'delete'
  v: number
}

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error'

export interface State {
  status: 'booting' | 'signedOut' | 'loading' | 'ready'
  userId: string | null
  email: string | null
  isOwner: boolean
  t: Tables
  settings: Settings
  outbox: Record<string, OutboxEntry>
  sync: { state: SyncState; lastAt: string | null; error: string | null }
}

/** Mirrors the column defaults in supabase/migrations/0001_init.sql (used offline / local mode). */
export const DEFAULT_SETTINGS: Settings = {
  theme: 'mocha',
  advanced: true,
  base_hue: 80,
  tagline: 'Get in control and get Kitted out',
  zip: null,
  owm_key: null,
  show_weights: true,
  onboarded: false,
  vehicles: {
    truck: { label: '6" lift, 37s, diesel', mpg: 15, tank: 30, fuel: 'diesel' },
    sxs: { label: 'stock (gas, 87 octane minimum)', mpg: 15, tank: 8, towMpg: 12, fuel: 'gas' },
    hauler: { towMpg: 10 },
  },
  calc: { preset: 'weekend', nights: 1, conditions: { wife: true, kids: true }, kidsCount: 2 },
  gas: {},
}

export const emptyTables = (): Tables => ({
  categories: {}, lists: {}, sections: {}, items: {}, tags: {}, trips: {}, shopping_items: {}, rules: {},
})

export const useStore = create<State>()(() => ({
  status: 'booting',
  userId: null,
  email: null,
  isOwner: false,
  t: emptyTables(),
  settings: DEFAULT_SETTINGS,
  outbox: {},
  sync: { state: 'idle', lastAt: null, error: null },
}))

let seq = 0
const listeners = new Set<() => void>()
/** Sync layer subscribes here to know when there is something to flush. */
export const onDirty = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const dirty = () => listeners.forEach((f) => f())

function enqueue(outbox: Record<string, OutboxEntry>, table: OutboxEntry['table'], ids: string[], op: OutboxEntry['op']) {
  const next = { ...outbox }
  for (const id of ids) next[`${table}:${id}`] = { table, id, op, v: ++seq }
  return next
}

const stamp = () => new Date().toISOString()

export function put<K extends TableName>(table: K, rows: RowMap[K][]) {
  if (!rows.length) return
  useStore.setState((s) => {
    const tbl = { ...s.t[table] } as Record<string, RowMap[K]>
    const ts = stamp()
    for (const r of rows) tbl[r.id] = { ...r, updated_at: ts }
    return { t: { ...s.t, [table]: tbl }, outbox: enqueue(s.outbox, table, rows.map((r) => r.id), 'upsert') }
  })
  dirty()
}

export function patch<K extends TableName>(table: K, id: string, changes: Partial<RowMap[K]>) {
  patchMany(table, [[id, changes]])
}

export function patchMany<K extends TableName>(table: K, list: [string, Partial<RowMap[K]>][]) {
  if (!list.length) return
  useStore.setState((s) => {
    const tbl = { ...s.t[table] } as Record<string, RowMap[K]>
    const ts = stamp()
    const ids: string[] = []
    for (const [id, changes] of list) {
      if (!tbl[id]) continue
      tbl[id] = { ...tbl[id], ...changes, updated_at: ts }
      ids.push(id)
    }
    return { t: { ...s.t, [table]: tbl }, outbox: enqueue(s.outbox, table, ids, 'upsert') }
  })
  dirty()
}

/** Hard delete. Cascades locally the same way the DB's ON DELETE CASCADE does. */
export function remove(table: TableName, ids: string[]) {
  if (!ids.length) return
  useStore.setState((s) => {
    const t = { ...s.t }
    let outbox = s.outbox
    const drop = (tb: TableName, dropIds: string[]) => {
      if (!dropIds.length) return
      const copy = { ...t[tb] } as Record<string, unknown>
      for (const id of dropIds) delete copy[id]
      ;(t as Record<TableName, unknown>)[tb] = copy
      outbox = enqueue(outbox, tb, dropIds, 'delete')
    }
    const set = new Set(ids)
    let listIds: string[] = []
    let sectionIds: string[] = []
    let itemIds: string[] = []
    if (table === 'categories') {
      listIds = Object.values(t.lists).filter((l) => l.category_id && set.has(l.category_id)).map((l) => l.id)
    }
    if (table === 'lists') listIds = ids
    if (table === 'categories' || table === 'lists') {
      const ls = new Set(listIds)
      sectionIds = Object.values(t.sections).filter((x) => ls.has(x.list_id)).map((x) => x.id)
    }
    if (table === 'sections') sectionIds = ids
    if (sectionIds.length) {
      const ss = new Set(sectionIds)
      itemIds = Object.values(t.items).filter((x) => ss.has(x.section_id)).map((x) => x.id)
    }
    // children first locally; the flush sends upserts before deletes, deletes are idempotent
    drop('items', table === 'items' ? ids : itemIds)
    if (table !== 'items') {
      drop('sections', sectionIds)
      if (table === 'categories' || table === 'lists') drop('lists', listIds)
      if (table === 'categories') drop('categories', ids)
      if (!['categories', 'lists', 'sections'].includes(table)) drop(table, ids)
    }
    return { t, outbox }
  })
  dirty()
}

export function patchSettings(changes: Partial<Settings>) {
  useStore.setState((s) => ({
    settings: { ...s.settings, ...changes, updated_at: stamp() },
    outbox: enqueue(s.outbox, 'settings', [s.userId ?? 'local'], 'upsert'),
  }))
  dirty()
}

/** Replace everything (after a pull or a cache load). Does not touch the outbox. */
export function hydrate(t: Tables, settings: Settings) {
  useStore.setState({ t, settings })
}
