// THE single source of truth for "what categories/lists/sections exist and where they
// belong". Every UI surface — tabs, category switcher, rename dialogs, move-item pickers,
// delete detection, labels, the build-editor gate — reads from here. Built-in and custom
// rows are the same shape; nothing is hard-coded per surface.

import type { Category, Item, List, Section, SystemList, Tables, Tag } from '../domain/types'
import { useStore } from './store'

export interface CategoryNode {
  category: Category
  lists: List[]
}

export interface Registry {
  /** Visible categories in order, each with its visible gear lists in order */
  tree: CategoryNode[]
  /** Visible gear lists, flattened in display order */
  gearLists: List[]
  system: Partial<Record<SystemList, List>>
  listById: Record<string, List>
  categoryById: Record<string, Category>
  /** Destinations for "Move item…": every visible list, grouped */
  moveTargets: { label: string; lists: List[] }[]
  /** Soft-deleted built-ins available to restore */
  deleted: { categories: Category[]; lists: List[]; sections: Section[] }
}

const byPos = <T extends { position: number; name?: string }>(a: T, b: T) =>
  a.position - b.position || (a.name ?? '').localeCompare(b.name ?? '')

const regCache = new WeakMap<object, WeakMap<object, WeakMap<object, Registry>>>()

export function buildRegistry(t: Pick<Tables, 'categories' | 'lists' | 'sections'>): Registry {
  let l1 = regCache.get(t.categories)
  if (!l1) regCache.set(t.categories, (l1 = new WeakMap()))
  let l2 = l1.get(t.lists)
  if (!l2) l1.set(t.lists, (l2 = new WeakMap()))
  const hit = l2.get(t.sections)
  if (hit) return hit

  const cats = Object.values(t.categories)
  const lists = Object.values(t.lists)
  const visibleCats = cats.filter((c) => !c.deleted_at).sort(byPos)
  const visibleCatIds = new Set(visibleCats.map((c) => c.id))

  const tree = visibleCats.map((category) => ({
    category,
    lists: lists.filter((l) => l.category_id === category.id && !l.deleted_at && !l.system).sort(byPos),
  }))
  const gearLists = tree.flatMap((n) => n.lists)
  const system: Registry['system'] = {}
  for (const l of lists) if (l.system && !l.deleted_at) system[l.system] = l

  const visibleListIds = new Set([...gearLists, ...Object.values(system)].map((l) => l.id))
  const reg: Registry = {
    tree,
    gearLists,
    system,
    listById: t.lists,
    categoryById: t.categories,
    moveTargets: [
      ...tree.filter((n) => n.lists.length).map((n) => ({ label: n.category.name, lists: n.lists })),
      { label: 'Trip tools', lists: Object.values(system) as List[] },
    ],
    deleted: {
      categories: cats.filter((c) => c.deleted_at && c.builtin_key).sort(byPos),
      lists: lists.filter((l) => l.deleted_at && l.builtin_key).sort(byPos),
      sections: Object.values(t.sections)
        .filter((s) => s.deleted_at && s.builtin_key && visibleListIds.has(s.list_id))
        .sort(byPos),
    },
  }
  // lists orphaned by a deleted category are restorable through the category
  reg.deleted.lists = reg.deleted.lists.filter((l) => !l.category_id || visibleCatIds.has(l.category_id))
  l2.set(t.sections, reg)
  return reg
}

export const useRegistry = () =>
  useStore((s) => buildRegistry(s.t))

// ─── helpers over the registry (pure) ─────────────────────────
export const isBuildList = (list: List | undefined) => list?.kind === 'build'

export function listLabel(reg: Registry, listId: string): string {
  const l = reg.listById[listId]
  if (!l) return 'Unknown list'
  const c = l.category_id ? reg.categoryById[l.category_id] : null
  return c ? `${c.name} › ${l.name}` : l.name
}

export function categoryOfList(reg: Registry, listId: string): Category | null {
  const l = reg.listById[listId]
  return l?.category_id ? reg.categoryById[l.category_id] ?? null : null
}

// ─── section / item index ─────────────────────────────────────
export interface Index {
  sectionsByList: Record<string, Section[]>
  itemsBySection: Record<string, Item[]>
  /** item id → list id */
  listOfItem: Record<string, string>
}

const idxCache = new WeakMap<object, WeakMap<object, Index>>()

export function buildIndex(t: Pick<Tables, 'sections' | 'items'>): Index {
  let l1 = idxCache.get(t.sections)
  if (!l1) idxCache.set(t.sections, (l1 = new WeakMap()))
  const hit = l1.get(t.items)
  if (hit) return hit
  const sectionsByList: Record<string, Section[]> = {}
  const itemsBySection: Record<string, Item[]> = {}
  const listOfItem: Record<string, string> = {}
  for (const s of Object.values(t.sections)) if (!s.deleted_at) (sectionsByList[s.list_id] ??= []).push(s)
  for (const k in sectionsByList) sectionsByList[k].sort(byPos)
  for (const i of Object.values(t.items)) {
    if (i.deleted_at) continue
    ;(itemsBySection[i.section_id] ??= []).push(i)
    const sec = t.sections[i.section_id]
    if (sec) listOfItem[i.id] = sec.list_id
  }
  for (const k in itemsBySection) itemsBySection[k].sort(byPos)
  const idx = { sectionsByList, itemsBySection, listOfItem }
  l1.set(t.items, idx)
  return idx
}

export const useIndex = () => useStore((s) => buildIndex(s.t))

export function itemsOfList(idx: Index, listId: string): Item[] {
  return (idx.sectionsByList[listId] ?? []).flatMap((s) => idx.itemsBySection[s.id] ?? [])
}

// ─── tags ─────────────────────────────────────────────────────
export interface Tags {
  /** Visible tags in display order */
  tags: Tag[]
  /** Visible tags by id (deleted tags are absent, so their ids on items are ignored) */
  tagById: Record<string, Tag>
}

const tagCache = new WeakMap<object, Tags>()

export function buildTags(t: Pick<Tables, 'tags'>): Tags {
  const hit = tagCache.get(t.tags)
  if (hit) return hit
  const tags = Object.values(t.tags).filter((x) => !x.deleted_at).sort(byPos)
  const out = { tags, tagById: Object.fromEntries(tags.map((x) => [x.id, x])) }
  tagCache.set(t.tags, out)
  return out
}

export const useTags = () => useStore((s) => buildTags(s.t))

/** An item's visible tags, in tag display order. */
export const tagsOfItem = (tags: Tags, item: Item): Tag[] =>
  item.tag_ids.length ? tags.tags.filter((t) => item.tag_ids.includes(t.id)) : []
