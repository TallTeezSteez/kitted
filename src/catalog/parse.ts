import { isConditionKey } from '../domain/conditions'
import type { ConditionKey, Scale } from '../domain/types'
import { LIST_CONTENT } from './content'

export interface ParsedItem {
  key: string
  name: string
  qty: number
  notes: string | null
  scale: Scale | null
  condition: ConditionKey | null
  attachments: string[]
  ammo_used: string | null
}

export interface ParsedSection {
  key: string
  name: string
  note: string | null
  items: ParsedItem[]
}

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)

function parseOpts(parts: string[]) {
  const o: Record<string, string> = {}
  for (const p of parts) {
    const i = p.indexOf('=')
    if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim()
  }
  return o
}

const cache = new Map<string, ParsedSection[]>()

/** Parse the default content of one built-in list. Keys are stable across parses. */
export function parseListContent(listKey: string): ParsedSection[] {
  const hit = cache.get(listKey)
  if (hit) return hit
  const src = LIST_CONTENT[listKey] ?? ''
  const sections: ParsedSection[] = []
  const seen = new Set<string>()
  const uniq = (k: string) => {
    let key = k
    for (let n = 2; seen.has(key); n++) key = `${k}-${n}`
    seen.add(key)
    return key
  }
  for (const raw of src.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const [head, ...rest] = line.split('|').map((s) => s.trim())
    const o = parseOpts(rest)
    if (head.startsWith('## ')) {
      const name = head.slice(3).trim()
      sections.push({ key: uniq(`${listKey}/${slug(name)}`), name, note: o.note || null, items: [] })
      continue
    }
    if (!sections.length) sections.push({ key: uniq(`${listKey}/general`), name: 'General', note: null, items: [] })
    const sec = sections[sections.length - 1]
    const per = o.per as Scale | undefined
    sections[sections.length - 1].items.push({
      key: uniq(`${sec.key}/${slug(head)}`),
      name: head,
      qty: Math.max(1, parseInt(o.q ?? '1', 10) || 1),
      notes: o.note || null,
      scale: per === 'day' || per === 'night' || per === 'person' ? per : null,
      condition: o.when && isConditionKey(o.when) ? o.when : null,
      attachments: o.att ? o.att.split(';').map((s) => s.trim()).filter(Boolean) : [],
      ammo_used: o.ammo || null,
    })
  }
  cache.set(listKey, sections)
  return sections
}
