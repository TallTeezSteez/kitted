// Turns the catalog into concrete rows for one account.

import type { Category, Item, List, Section, Tag } from '../domain/types'
import { newId } from '../lib/id'
import { parseListContent } from './parse'
import { BUILTIN_TAGS, CATALOG, SYSTEM_LISTS } from './structure'

export interface SeedRows {
  categories: Category[]
  lists: List[]
  sections: Section[]
  items: Item[]
}

const now = () => new Date().toISOString()

export function seedListContent(listKey: string, listId: string): Pick<SeedRows, 'sections' | 'items'> {
  const sections: Section[] = []
  const items: Item[] = []
  parseListContent(listKey).forEach((ps, si) => {
    const sectionId = newId()
    sections.push({
      id: sectionId, list_id: listId, name: ps.name, note: ps.note,
      position: si + 1, builtin_key: ps.key, deleted_at: null, updated_at: now(),
    })
    ps.items.forEach((pi, ii) => {
      items.push({
        id: newId(), section_id: sectionId, name: pi.name, qty: pi.qty,
        price: null, link: null, photo: null, notes: pi.notes, weight_oz: null,
        checked: false, scale: pi.scale, condition: pi.condition,
        attachments: pi.attachments, ammo_used: pi.ammo_used, tag_ids: [],
        position: ii + 1, builtin_key: pi.key, deleted_at: null, updated_at: now(),
      })
    })
  })
  return { sections, items }
}

export function seedEverything(): SeedRows {
  const out: SeedRows = { categories: [], lists: [], sections: [], items: [] }
  const addList = (l: List, key: string) => {
    out.lists.push(l)
    const c = seedListContent(key, l.id)
    out.sections.push(...c.sections)
    out.items.push(...c.items)
  }
  CATALOG.forEach((cc, ci) => {
    const catId = newId()
    out.categories.push({
      id: catId, name: cc.name, icon: cc.icon, position: ci + 1,
      builtin_key: cc.key, deleted_at: null, updated_at: now(),
    })
    cc.lists.forEach((cl, li) =>
      addList({
        id: newId(), category_id: catId, name: cl.name, kind: cl.kind, system: null,
        position: li + 1, builtin_key: cl.key, deleted_at: null, updated_at: now(),
      }, cl.key),
    )
  })
  SYSTEM_LISTS.forEach((sl, i) =>
    addList({
      id: newId(), category_id: null, name: sl.name, kind: 'gear', system: sl.system,
      position: i + 1, builtin_key: sl.key, deleted_at: null, updated_at: now(),
    }, sl.key),
  )
  return out
}

/** Built-in tags for local mode (on the server they come with the account). */
export function seedTags(): Tag[] {
  return BUILTIN_TAGS.map((t, i) => ({
    id: newId(), name: t.name, color: t.color, icon: t.icon,
    position: i + 1, builtin_key: t.key, deleted_at: null, updated_at: now(),
  }))
}
