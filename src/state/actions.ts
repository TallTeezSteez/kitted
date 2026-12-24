// Domain operations. UI calls these; they call the store primitives.

import { seedEverything, seedListContent } from '../catalog/seed'
import type {
  Category, ConditionKey, Item, List, ListKind, Rule, Section, ShoppingItem, TableName, Tag, Trip, TripConfig,
} from '../domain/types'
import { newId, posBetween } from '../lib/id'
import { supabase } from '../lib/supabase'
import { buildIndex, buildRegistry, buildTags, itemsOfList } from './registry'
import { patch, patchMany, patchSettings, put, remove, useStore } from './store'
import { flush } from './sync'

const S = () => useStore.getState()
const reg = () => buildRegistry(S().t)
const idx = () => buildIndex(S().t)
const lastPos = (rows: { position: number }[]) => posBetween(rows.length ? Math.max(...rows.map((r) => r.position)) : undefined)

type Orderable = 'categories' | 'lists' | 'sections' | 'items' | 'tags' | 'shopping_items' | 'rules'
export type Dir = 'up' | 'down' | 'top' | 'bottom'

function reorder(table: Orderable, siblings: { id: string; position: number }[], id: string, dir: Dir) {
  const i = siblings.findIndex((s) => s.id === id)
  if (i < 0) return
  const others = siblings.filter((s) => s.id !== id)
  let at = dir === 'up' ? i - 1 : dir === 'down' ? i + 1 : dir === 'top' ? 0 : others.length
  at = Math.max(0, Math.min(others.length, at))
  patch(table, id, { position: posBetween(others[at - 1]?.position, others[at]?.position) } as never)
}

/** Built-ins are soft-deleted (restorable); custom rows are removed for real. */
function softOrHard(table: 'categories' | 'lists' | 'sections' | 'items' | 'tags', row: { id: string; builtin_key: string | null }) {
  if (row.builtin_key) patch(table, row.id, { deleted_at: new Date().toISOString() } as never)
  else remove(table, [row.id])
}

// ─── categories ───────────────────────────────────────────────
export function addCategory(name: string, icon = 'box'): string {
  const id = newId()
  put('categories', [{ id, name, icon, position: lastPos(reg().tree.map((n) => n.category)), builtin_key: null, deleted_at: null }])
  return id
}
export const renameCategory = (id: string, name: string, icon?: string) =>
  patch('categories', id, icon ? { name, icon } : { name })
export const moveCategory = (id: string, dir: Dir) => reorder('categories', reg().tree.map((n) => n.category), id, dir)

export function deleteCategory(id: string, moveListsTo?: string) {
  const c = S().t.categories[id]
  if (!c) return
  if (moveListsTo) {
    const target = reg().tree.find((n) => n.category.id === moveListsTo)
    let p = lastPos(target?.lists ?? [])
    const lists = Object.values(S().t.lists).filter((l) => l.category_id === id)
    patchMany('lists', lists.map((l) => [l.id, { category_id: moveListsTo, position: p++ }]))
  }
  softOrHard('categories', c)
}

// ─── lists ────────────────────────────────────────────────────
export function addList(categoryId: string, name: string, kind: ListKind = 'gear'): string {
  const id = newId()
  const siblings = reg().tree.find((n) => n.category.id === categoryId)?.lists ?? []
  put('lists', [{ id, category_id: categoryId, name, kind, system: null, position: lastPos(siblings), builtin_key: null, deleted_at: null }])
  addSection(id, 'General')
  return id
}
export const renameList = (id: string, name: string) => patch('lists', id, { name })
export const setListKind = (id: string, kind: ListKind) => patch('lists', id, { kind })

export function moveListToCategory(id: string, categoryId: string) {
  const siblings = reg().tree.find((n) => n.category.id === categoryId)?.lists ?? []
  patch('lists', id, { category_id: categoryId, position: lastPos(siblings) })
}
export function moveList(id: string, dir: Dir) {
  const l = S().t.lists[id]
  const siblings = reg().tree.find((n) => n.category.id === l?.category_id)?.lists ?? []
  reorder('lists', siblings, id, dir)
}
export function deleteList(id: string) {
  const l = S().t.lists[id]
  if (l && !l.system) softOrHard('lists', l)
}

export function setListChecked(listId: string, checked: boolean) {
  const items = itemsOfList(idx(), listId).filter((i) => i.checked !== checked)
  patchMany('items', items.map((i) => [i.id, { checked }]))
}

/** Put a built-in list back exactly as a new account gets it. */
export function resetListToDefaults(listId: string) {
  const l = S().t.lists[listId]
  if (!l?.builtin_key) return
  const secIds = Object.values(S().t.sections).filter((s) => s.list_id === listId).map((s) => s.id)
  remove('sections', secIds)
  const { sections, items } = seedListContent(l.builtin_key, listId)
  put('sections', sections)
  put('items', items)
  if (l.deleted_at) patch('lists', listId, { deleted_at: null })
}

// ─── sections ─────────────────────────────────────────────────
export function addSection(listId: string, name: string, note: string | null = null): string {
  const id = newId()
  put('sections', [{ id, list_id: listId, name, note, position: lastPos(idx().sectionsByList[listId] ?? []), builtin_key: null, deleted_at: null }])
  return id
}
export const renameSection = (id: string, name: string) => patch('sections', id, { name })
export const setSectionNote = (id: string, note: string | null) => patch('sections', id, { note: note || null })
export function moveSection(id: string, dir: Dir) {
  const s = S().t.sections[id]
  if (s) reorder('sections', idx().sectionsByList[s.list_id] ?? [], id, dir)
}
export function deleteSection(id: string) {
  const s = S().t.sections[id]
  if (s) softOrHard('sections', s)
}
export function setSectionChecked(id: string, checked: boolean) {
  const items = (idx().itemsBySection[id] ?? []).filter((i) => i.checked !== checked)
  patchMany('items', items.map((i) => [i.id, { checked }]))
}
export type SortMode = 'az' | 'za' | 'unchecked' | 'price'
export function sortSection(id: string, mode: SortMode) {
  const items = [...(idx().itemsBySection[id] ?? [])]
  const cmp: Record<SortMode, (a: Item, b: Item) => number> = {
    az: (a, b) => a.name.localeCompare(b.name),
    za: (a, b) => b.name.localeCompare(a.name),
    unchecked: (a, b) => Number(a.checked) - Number(b.checked) || a.position - b.position,
    price: (a, b) => (b.price ?? -1) - (a.price ?? -1),
  }
  items.sort(cmp[mode])
  patchMany('items', items.map((it, i) => [it.id, { position: i + 1 }]))
}

// ─── items ────────────────────────────────────────────────────
export type ItemDraft = Partial<Omit<Item, 'id' | 'section_id' | 'position' | 'builtin_key' | 'deleted_at'>> & { name: string }

export function addItem(sectionId: string, draft: ItemDraft): string {
  const id = newId()
  put('items', [{
    id, section_id: sectionId, qty: 1, price: null, link: null, photo: null, notes: null, weight_oz: null,
    checked: false, scale: null, condition: null, attachments: [], ammo_used: null, tag_ids: [],
    ...draft,
    position: lastPos(idx().itemsBySection[sectionId] ?? []), builtin_key: null, deleted_at: null,
  }])
  return id
}
export const updateItem = (id: string, changes: Partial<Item>) => patch('items', id, changes)
export const toggleItem = (id: string) => patch('items', id, { checked: !S().t.items[id]?.checked })
export function deleteItem(id: string) {
  const i = S().t.items[id]
  if (i) softOrHard('items', i)
}
export function duplicateItem(id: string) {
  const i = S().t.items[id]
  if (!i) return
  const sibs = idx().itemsBySection[i.section_id] ?? []
  const next = sibs[sibs.findIndex((s) => s.id === id) + 1]
  put('items', [{ ...i, id: newId(), name: `${i.name} (copy)`, checked: false, builtin_key: null, position: posBetween(i.position, next?.position) }])
}
/** Move to another section (any list). beforeId → insert above that item, else append. */
export function moveItem(id: string, sectionId: string, beforeId?: string) {
  const sibs = (idx().itemsBySection[sectionId] ?? []).filter((s) => s.id !== id)
  let position: number
  if (beforeId) {
    const at = sibs.findIndex((s) => s.id === beforeId)
    position = posBetween(sibs[at - 1]?.position, sibs[at]?.position)
  } else position = lastPos(sibs)
  patch('items', id, { section_id: sectionId, position })
}
export function moveItemDir(id: string, dir: Dir) {
  const i = S().t.items[id]
  if (i) reorder('items', idx().itemsBySection[i.section_id] ?? [], id, dir)
}

// ─── tags ─────────────────────────────────────────────────────
export function toggleItemTag(itemId: string, tagId: string) {
  const i = S().t.items[itemId]
  if (!i) return
  const has = i.tag_ids.includes(tagId)
  patch('items', itemId, { tag_ids: has ? i.tag_ids.filter((t) => t !== tagId) : [...i.tag_ids, tagId] })
}
export function addTag(name: string, color = 'neutral', icon: string | null = 'tag'): string {
  const id = newId()
  put('tags', [{ id, name, color, icon, position: lastPos(buildTags(S().t).tags), builtin_key: null, deleted_at: null }])
  return id
}
export const updateTag = (id: string, changes: Partial<Pick<Tag, 'name' | 'color' | 'icon'>>) => patch('tags', id, changes)
/** Built-in tags soft-delete (items keep the id, so restoring brings badges back).
 *  Custom tags are removed for real, and stripped from every item in the same step. */
export function deleteTag(id: string) {
  const tag = S().t.tags[id]
  if (!tag) return
  if (!tag.builtin_key) {
    const tagged = Object.values(S().t.items).filter((i) => i.tag_ids.includes(id))
    patchMany('items', tagged.map((i) => [i.id, { tag_ids: i.tag_ids.filter((t) => t !== id) }]))
  }
  softOrHard('tags', tag)
}
export const restoreTag = (id: string) => patch('tags', id, { deleted_at: null })

// ─── restore / reset ──────────────────────────────────────────
export function restore(table: 'categories' | 'lists' | 'sections', id: string) {
  patch(table, id, { deleted_at: null } as never)
}

export function restoreDeletedItems(listId: string) {
  const secs = new Set((idx().sectionsByList[listId] ?? []).map((s) => s.id))
  const items = Object.values(S().t.items).filter((i) => i.deleted_at && secs.has(i.section_id))
  patchMany('items', items.map((i) => [i.id, { deleted_at: null }]))
}

function wipeLists(includeSystemContent: boolean) {
  const t = S().t
  remove('categories', Object.keys(t.categories))
  const orphans = Object.values(S().t.lists).filter((l) => !l.system).map((l) => l.id)
  remove('lists', orphans)
  if (includeSystemContent) {
    const sys = new Set(Object.values(S().t.lists).filter((l) => l.system).map((l) => l.id))
    remove('sections', Object.values(S().t.sections).filter((s) => sys.has(s.list_id)).map((s) => s.id))
  }
}

export function resetToDefaults() {
  const t = S().t
  remove('categories', Object.keys(t.categories))
  remove('lists', Object.keys(S().t.lists))
  const rows = seedEverything()
  put('categories', rows.categories)
  put('lists', rows.lists)
  put('sections', rows.sections)
  put('items', rows.items)
}

/** Blank slate: every category and list gone; Camp Menu / Packing shells stay but empty. */
export function deleteAllLists() {
  wipeLists(true)
  // make sure the tool lists exist even if never seeded
  for (const system of ['campmenu', 'packing'] as const) {
    if (!reg().system[system]) {
      put('lists', [{ id: newId(), category_id: null, name: system === 'campmenu' ? 'Camp Menu' : 'Packing List', kind: 'gear', system, position: 1, builtin_key: system, deleted_at: null }])
    }
  }
}

export async function deleteAccount() {
  if (!supabase) {
    useStore.setState({ outbox: {} })
    resetToDefaults()
    return
  }
  useStore.setState({ outbox: {} })
  const { error } = await supabase.rpc('delete_my_account')
  if (error) throw error
  await supabase.auth.signOut()
}

// ─── shopping ─────────────────────────────────────────────────
export function addShopping(name: string, extra: Partial<ShoppingItem> = {}): string {
  const existing = Object.values(S().t.shopping_items).find((s) => s.name.toLowerCase() === name.toLowerCase() && !s.in_cart)
  if (existing) {
    patch('shopping_items', existing.id, { qty: Math.max(existing.qty, extra.qty ?? 1), price: extra.price ?? existing.price })
    return existing.id
  }
  const id = newId()
  put('shopping_items', [{
    id, name, qty: 1, price: null, link: null, source: null, in_cart: false,
    position: lastPos(Object.values(S().t.shopping_items)), ...extra,
  }])
  return id
}
export const updateShopping = (id: string, c: Partial<ShoppingItem>) => patch('shopping_items', id, c)
export const deleteShopping = (ids: string[]) => remove('shopping_items', ids)
export function moveShopping(id: string, dir: Dir) {
  const rows = Object.values(S().t.shopping_items).sort((a, b) => a.position - b.position)
  reorder('shopping_items', rows, id, dir)
}

// ─── rules ────────────────────────────────────────────────────
export function addRule(condition: ConditionKey | 'always', message: string, add_to_shopping = false) {
  put('rules', [{ id: newId(), condition, message, add_to_shopping, enabled: true, position: lastPos(Object.values(S().t.rules)) }])
}
export const updateRule = (id: string, c: Partial<Rule>) => patch('rules', id, c)
export const deleteRule = (id: string) => remove('rules', [id])

// ─── trips ────────────────────────────────────────────────────
const checkedKeys = (listId: string | undefined) =>
  listId ? itemsOfList(idx(), listId).filter((i) => i.checked).map((i) => i.builtin_key ?? i.id) : []

export function saveTrip(name: string, trip_date: string | null, existingId?: string): string {
  const r = reg()
  const { calc, gas } = S().settings
  const config: TripConfig = {
    calc, gas,
    menuChecked: checkedKeys(r.system.campmenu?.id),
    packingChecked: checkedKeys(r.system.packing?.id),
  }
  const id = existingId ?? newId()
  const prev = existingId ? S().t.trips[existingId] : undefined
  put('trips', [{ id, name, trip_date, config, created_at: prev?.created_at ?? new Date().toISOString() } satisfies Trip])
  return id
}

export function loadTrip(id: string) {
  const trip = S().t.trips[id]
  if (!trip) return
  patchSettings({ calc: trip.config.calc, gas: trip.config.gas ?? {} })
  const r = reg()
  const apply = (listId: string | undefined, keys: string[]) => {
    if (!listId) return
    const want = new Set(keys)
    const items = itemsOfList(idx(), listId)
    patchMany('items', items
      .filter((i) => want.has(i.builtin_key ?? i.id) !== i.checked)
      .map((i) => [i.id, { checked: !i.checked }]))
  }
  apply(r.system.campmenu?.id, trip.config.menuChecked ?? [])
  apply(r.system.packing?.id, trip.config.packingChecked ?? [])
}
export const deleteTrip = (id: string) => remove('trips', [id])

// ─── export ───────────────────────────────────────────────────
export async function exportData() {
  await flush().catch(() => {})
  const s = S()
  const r = reg()
  const i = idx()
  const listOut = (l: List) => ({
    name: l.name,
    kind: l.kind,
    builtin: l.builtin_key,
    sections: (i.sectionsByList[l.id] ?? []).map((sec: Section) => ({
      name: sec.name,
      note: sec.note,
      items: (i.itemsBySection[sec.id] ?? []).map(({ id: _id, section_id: _s, position: _p, deleted_at: _d, updated_at: _u, ...rest }) => rest),
    })),
  })
  const out = {
    app: 'Kitted',
    exportedAt: new Date().toISOString(),
    account: s.email,
    settings: { ...s.settings, owm_key: s.settings.owm_key ? '(saved — not exported)' : null },
    categories: r.tree.map((n: { category: Category; lists: List[] }) => ({ name: n.category.name, icon: n.category.icon, lists: n.lists.map(listOut) })),
    campMenu: r.system.campmenu ? listOut(r.system.campmenu) : null,
    packingList: r.system.packing ? listOut(r.system.packing) : null,
    trips: Object.values(s.t.trips),
    shoppingList: Object.values(s.t.shopping_items),
    rules: Object.values(s.t.rules),
  }
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `kitted-export-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export type { TableName }
