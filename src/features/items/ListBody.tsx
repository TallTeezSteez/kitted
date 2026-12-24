// Sections + items of one list. Used by gear lists, Camp Menu and Packing List.

import { useState } from 'react'
import { CONDITION_BY_KEY } from '../../domain/conditions'
import { neededThisTrip, scaledQty, type TripShape } from '../../domain/plan'
import type { Item, Section } from '../../domain/types'
import { fmtWeight, moneyShort } from '../../lib/format'
import { addItem, addShopping, moveItem, toggleItem } from '../../state/actions'
import { toggleCollapsed, usePrefs, type Filter } from '../../state/prefs'
import { tagsOfItem, useIndex, useRegistry, useTags, isBuildList, type Tags } from '../../state/registry'
import { useStore } from '../../state/store'
import { Icon } from '../../ui/Icon'
import { menuFromButton, toast, useContextMenu } from '../../ui/overlay'
import { TagBadge } from '../../ui/TagChip'
import { itemMenu, sectionMenu } from './menus'

export interface ListBodyProps {
  listId: string
  query?: string
  filter?: Filter
  /** Show only items carrying this tag id */
  tagId?: string | null
  /** When set, condition-tagged items are dimmed if not needed and scaled qty is shown */
  shape?: TripShape
  /** Restrict to these section ids (Camp Menu meal filter) */
  onlySections?: Set<string>
  emptyHint?: string
}

let dragId: string | null = null

export function matchesFilter(i: Item, filter: Filter, shape?: TripShape) {
  switch (filter) {
    case 'todo': return !i.checked
    case 'packed': return i.checked
    case 'trip': return shape ? neededThisTrip(i, shape) : true
    case 'buy': return i.price != null
    case 'notes': return !!i.notes
    default: return true
  }
}

export function matchesQuery(i: Item, q: string, tags?: Tags) {
  if (!q) return true
  const tagNames = tags ? tagsOfItem(tags, i).map((t) => t.name).join(' ') : ''
  const hay = `${i.name} ${i.notes ?? ''} ${i.attachments.join(' ')} ${i.ammo_used ?? ''} ${tagNames}`.toLowerCase()
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))
}

export function ListBody({ listId, query = '', filter = 'all', tagId = null, shape, onlySections, emptyHint }: ListBodyProps) {
  const idx = useIndex()
  const tags = useTags()
  const sections = (idx.sectionsByList[listId] ?? []).filter((s) => !onlySections || onlySections.has(s.id))
  const tag = tagId ? tags.tagById[tagId] : undefined
  const filtering = !!query || filter !== 'all' || !!tag

  if (!sections.length)
    return (
      <div className="empty">
        <Icon name="clipboard" size={28} />
        <p>{emptyHint ?? 'No sections yet.'}</p>
        <p className="muted small">Right-click or long-press the list tab to add a section.</p>
      </div>
    )

  const rows = sections.map((s) => {
    const all = idx.itemsBySection[s.id] ?? []
    const items = all.filter((i) =>
      matchesFilter(i, filter, shape) && matchesQuery(i, query, tags) && (!tag || i.tag_ids.includes(tag.id)))
    return { s, all, items }
  })
  const shown = rows.reduce((a, r) => a + r.items.length, 0)
  const blocks = rows.map(({ s, all, items }) =>
    filtering && !items.length ? null : (
      <SectionBlock key={s.id} section={s} items={items} total={all} listId={listId} shape={shape} forceOpen={filtering} />
    ),
  )

  return (
    <div className="sections">
      {blocks}
      {filtering && !shown && (
        <div className="empty">
          <p>{tag && !query && filter === 'all' ? `Nothing tagged ${tag.name} here.` : `Nothing matches${query ? ` “${query}”` : ''} here.`}</p>
        </div>
      )}
    </div>
  )
}

function SectionBlock({ section, items, total, listId, shape, forceOpen }: {
  section: Section; items: Item[]; total: Item[]; listId: string; shape?: TripShape; forceOpen: boolean
}) {
  const collapsed = usePrefs((p) => !!p.collapsed[section.id]) && !forceOpen
  const cm = useContextMenu(() => sectionMenu(section), section.name)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [over, setOver] = useState(false)
  const packed = total.filter((i) => i.checked).length
  const allPacked = total.length > 0 && packed === total.length

  return (
    <section className={`item-section ${over ? 'drop-target' : ''}`}>
      <header
        className="section-head"
        {...cm}
        onDragOver={(e) => { if (dragId) { e.preventDefault(); setOver(true) } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          if (dragId) moveItem(dragId, section.id)
          dragId = null
        }}
      >
        <button className="section-title" onClick={() => toggleCollapsed(section.id)} aria-expanded={!collapsed}>
          <h3>{section.name}</h3>
          {section.note && <span className="section-note">{section.note}</span>}
        </button>
        <span className={`count-pill ${allPacked ? 'done' : ''}`}>{allPacked ? 'All packed' : `${packed} of ${total.length}`}</span>
        <button className="iconbtn small ghost" onClick={() => { setAdding(true); if (collapsed) toggleCollapsed(section.id) }} aria-label={`Add item to ${section.name}`}>
          <Icon name="plus" size={18} />
        </button>
        <button className="iconbtn small ghost sec-more" onClick={(e) => menuFromButton(e, sectionMenu(section), section.name)} aria-label="Section options">
          <Icon name="more" size={18} />
        </button>
        <button className="iconbtn small ghost" onClick={() => toggleCollapsed(section.id)} aria-label={collapsed ? 'Expand' : 'Collapse'}>
          <Icon name={collapsed ? 'chev-down' : 'chev-up'} size={18} />
        </button>
      </header>
      {!collapsed && (
        <div className="items">
          {items.map((i) => <ItemRow key={i.id} item={i} listId={listId} shape={shape} />)}
          {!items.length && !adding && <button className="item-empty" onClick={() => setAdding(true)}>No items — tap to add one</button>}
          {adding && (
            <form
              className="quick-add"
              onSubmit={(e) => {
                e.preventDefault()
                const name = draft.trim()
                if (!name) return setAdding(false)
                const m = name.match(/^(.*?)\s*[x×]\s*(\d+)$/i)
                addItem(section.id, m ? { name: m[1], qty: Math.max(1, +m[2]) } : { name })
                setDraft('')
              }}
            >
              <input
                autoFocus
                value={draft}
                placeholder="Add item…  (tip: “Headlamp x2”)"
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => !draft.trim() && setAdding(false)}
                onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
              />
              <button className="btn primary small" type="submit">Add</button>
            </form>
          )}
        </div>
      )}
    </section>
  )
}

function ItemRow({ item, listId, shape }: { item: Item; listId: string; shape?: TripShape }) {
  const reg = useRegistry()
  const itemTags = tagsOfItem(useTags(), item)
  const showWeights = useStore((s) => s.settings.show_weights)
  const cm = useContextMenu(() => itemMenu(item, listId), item.name)
  const [over, setOver] = useState(false)
  const needed = shape ? neededThisTrip(item, shape) : true
  const qty = shape && item.scale ? scaledQty(item, shape) : item.qty
  const build = isBuildList(reg.listById[listId])
  const cond = item.condition ? CONDITION_BY_KEY[item.condition] : null

  const meta: React.ReactNode[] = []
  // weight_oz is per item; the total is display-only
  if (showWeights && item.weight_oz) {
    meta.push(<span key="w">{qty > 1 ? `${fmtWeight(item.weight_oz)} each · ${fmtWeight(item.weight_oz * qty)}` : fmtWeight(item.weight_oz)}</span>)
  }
  if (item.scale) meta.push(<span key="s">{item.qty}/{item.scale}</span>)
  if (build && item.attachments.length) meta.push(<span key="a">{item.attachments.length} attachment{item.attachments.length > 1 ? 's' : ''}</span>)
  if (build && item.ammo_used) meta.push(<span key="am" className="ellipsis">{item.ammo_used}</span>)
  if (item.notes) meta.push(<span key="n" className="note-meta"><Icon name="note" size={12} /> <em>{item.notes}</em></span>)

  return (
    <div
      className={`item ${item.checked ? 'checked' : ''} ${needed ? '' : 'not-needed'} ${over ? 'drop-before' : ''}`}
      draggable
      onDragStart={(e) => { dragId = item.id; e.dataTransfer.effectAllowed = 'move' }}
      onDragEnd={() => { dragId = null }}
      onDragOver={(e) => { if (dragId && dragId !== item.id) { e.preventDefault(); e.stopPropagation(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setOver(false)
        if (dragId && dragId !== item.id) moveItem(dragId, item.section_id, item.id)
        dragId = null
      }}
      {...cm}
      onClick={() => toggleItem(item.id)}
      role="checkbox"
      aria-checked={item.checked}
      tabIndex={0}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), toggleItem(item.id))}
    >
      <span className="check" aria-hidden="true">{item.checked && <Icon name="check" size={16} strokeWidth={3} />}</span>
      <div className="item-main">
        <div className="item-name">
          <span className="name">{item.name}</span>
          {qty > 1 && <span className="qty">×{qty}</span>}
          {cond && <span className={`cond ${shape && !needed ? 'off' : ''}`}>{cond.tag}</span>}
          {itemTags.map((t) => <TagBadge key={t.id} tag={t} />)}
        </div>
        {meta.length > 0 && <div className="item-meta">{meta.reduce<React.ReactNode[]>((a, m, i) => (i ? [...a, <span key={`d${i}`} className="dot">·</span>, m] : [m]), [])}</div>}
      </div>
      {item.photo && <img className="thumb" src={item.photo} alt="" loading="lazy" />}
      {item.price != null && !item.checked && (
        <button
          className="price-tag"
          onClick={(e) => {
            e.stopPropagation()
            addShopping(item.name, { qty: item.qty, price: item.price, link: item.link, source: reg.listById[listId]?.name })
            toast(`“${item.name}” added to shopping list`)
          }}
          title="Add to shopping list"
        >
          {moneyShort(item.price)} · BUY
        </button>
      )}
      {item.link && (
        <a className="iconbtn small ghost" href={item.link} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} aria-label="Open link">
          <Icon name="link" size={16} />
        </a>
      )}
    </div>
  )
}
