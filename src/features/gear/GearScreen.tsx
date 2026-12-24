import { useEffect, useMemo, useRef, useState } from 'react'
import { tripShape } from '../../domain/plan'
import type { List } from '../../domain/types'
import { fmtLb } from '../../lib/format'
import { moveList } from '../../state/actions'
import { go, setPrefs, usePrefs, type Filter } from '../../state/prefs'
import { itemsOfList, listLabel, useIndex, useRegistry, useTags, isBuildList } from '../../state/registry'
import { useStore } from '../../state/store'
import { Fab } from '../../ui/Fab'
import { Icon } from '../../ui/Icon'
import { menuFromButton, openSheet, useContextMenu } from '../../ui/overlay'
import { ProgressRing } from '../../ui/ProgressRing'
import { TagToggle } from '../../ui/TagChip'
import { openAddItem } from '../items/AddItem'
import { ListBody, matchesQuery } from '../items/ListBody'
import { categoryMenu, listMenu, openCategoryDialog, openListDialog } from './structureMenus'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'todo', label: 'To pack' },
  { key: 'packed', label: 'Packed' },
  { key: 'trip', label: 'This trip' },
  { key: 'buy', label: 'Has price' },
  { key: 'notes', label: 'Has notes' },
]

export const TOOLS = [
  { label: 'Trip calc', icon: 'calc', route: { tab: 'calc', tool: 'trip' } },
  { label: 'Gas', icon: 'fuel', route: { tab: 'calc', tool: 'gas' } },
  { label: 'Camp menu', icon: 'utensils', route: { tab: 'plan', tool: 'menu' } },
  { label: 'Packing', icon: 'shirt', route: { tab: 'plan', tool: 'packing' } },
  { label: 'Shopping', icon: 'cart', route: { tab: 'plan', tool: 'shopping' } },
  { label: 'History', icon: 'history', route: { tab: 'plan', tool: 'history' } },
] as const

export function GearScreen({ listId: routeListId }: { listId?: string }) {
  const reg = useRegistry()
  const idx = useIndex()
  const settings = useStore((s) => s.settings)
  const lastListId = usePrefs((p) => p.lastListId)
  const filter = usePrefs((p) => p.filter)
  const tags = useTags()
  const tagFilter = usePrefs((p) => p.tagFilter ?? null)
  const toolbarOpen = usePrefs((p) => p.toolbarOpen)
  const [query, setQuery] = useState('')

  const candidate = routeListId ?? lastListId
  const list: List | undefined =
    (candidate && reg.gearLists.find((l) => l.id === candidate)) || reg.gearLists[0]

  useEffect(() => {
    if (list && list.id !== lastListId) setPrefs({ lastListId: list.id })
  }, [list, lastListId])

  const shape = useMemo(() => tripShape(settings.calc), [settings.calc])
  const advanced = settings.advanced

  const otherMatches = useMemo(() => {
    if (!query.trim() || !list) return []
    return reg.gearLists
      .filter((l) => l.id !== list.id)
      .map((l) => ({ l, n: itemsOfList(idx, l.id).filter((i) => matchesQuery(i, query.trim(), tags)).length }))
      .filter((x) => x.n > 0)
  }, [query, list, reg, idx, tags])

  if (!list) return <NoLists />

  const category = list.category_id ? reg.categoryById[list.category_id] : null
  const siblings = reg.tree.find((n) => n.category.id === list.category_id)?.lists ?? []
  const items = itemsOfList(idx, list.id)
  const packed = items.filter((i) => i.checked).length
  const weight = items.reduce((a, i) => a + (i.weight_oz ?? 0) * i.qty, 0)
  const effectiveFilter = advanced ? filter : 'all'
  const effectiveQuery = advanced ? query.trim() : ''
  // like the other filters, a tag only applies in advanced mode; a tag deleted since it was picked no longer filters
  const activeTag = advanced && tagFilter && tags.tagById[tagFilter] ? tagFilter : null

  return (
    <div className="screen gear">
      <CategoryPill categoryName={category?.name ?? 'Lists'} icon={category?.icon ?? 'folder'} count={siblings.length} />

      <div className="list-hero">
        <ListHeroText list={list}>
          <div className="mono stats">
            <span><b>{packed}</b>/{items.length} PACKED</span>
            {settings.show_weights && weight > 0 && <span className="stat-weight" title="Total weight">{fmtLb(weight)}</span>}
            {isBuildList(list) && <span className="badge-build">BUILDS</span>}
          </div>
        </ListHeroText>
        <ProgressRing value={items.length ? packed / items.length : 0} />
        <button className="iconbtn ghost hero-more" onClick={(e) => menuFromButton(e, listMenu(list), list.name)} aria-label="List options">
          <Icon name="more" />
        </button>
      </div>

      <ListCards lists={siblings} activeId={list.id} categoryId={list.category_id} />

      {advanced && (
        <nav className="tools-bar" aria-label="Trip tools">
          {TOOLS.map((t) => (
            <button key={t.label} className="tool-chip" onClick={() => go(t.route)}>
              <Icon name={t.icon} size={16} /> {t.label}
            </button>
          ))}
        </nav>
      )}

      {advanced && (
        <div className="findbar">
          <div className="searchbox">
            <Icon name="search" size={16} className="icon" />
            <input className="bare" type="search" placeholder="Search your gear" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search your gear" />
            {query && <button className="iconbtn small ghost" onClick={() => setQuery('')} aria-label="Clear search"><Icon name="x" size={16} /></button>}
            <button
              className={`iconbtn small filter-btn ${filter !== 'all' || activeTag || toolbarOpen ? 'on' : ''}`}
              onClick={() => setPrefs({ toolbarOpen: !toolbarOpen })}
              aria-label="Filters"
              aria-expanded={toolbarOpen}
            >
              <Icon name="filter" size={16} />
            </button>
          </div>
          {toolbarOpen && (
            <div className="filter-row" role="radiogroup" aria-label="Filter items">
              {FILTERS.map((f) => (
                <button key={f.key} role="radio" aria-checked={filter === f.key} className={`fchip ${filter === f.key ? 'on' : ''}`} onClick={() => setPrefs({ filter: f.key })}>
                  {filter === f.key && <Icon name="check" size={14} />} {f.label}
                </button>
              ))}
            </div>
          )}
          {toolbarOpen && tags.tags.length > 0 && (
            <div className="filter-row tag-row" role="radiogroup" aria-label="Filter by tag">
              {tags.tags.map((t) => (
                <TagToggle
                  key={t.id}
                  tag={t}
                  role="radio"
                  on={activeTag === t.id}
                  count={items.filter((i) => i.tag_ids.includes(t.id)).length}
                  onClick={() => setPrefs({ tagFilter: activeTag === t.id ? null : t.id })}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <ListBody listId={list.id} query={effectiveQuery} filter={effectiveFilter} tagId={activeTag} shape={effectiveFilter === 'trip' ? shape : undefined} />

      {otherMatches.length > 0 && (
        <div className="card other-matches">
          <div className="eyebrow">Also in other lists</div>
          {otherMatches.map(({ l, n }) => (
            <button key={l.id} className="pick" onClick={() => go({ tab: 'gear', listId: l.id })}>
              <span>{listLabel(reg, l.id)}</span>
              <span className="count-pill">{n}</span>
            </button>
          ))}
        </div>
      )}

      <Fab onClick={() => openAddItem(list.id)} label="Add item" />
    </div>
  )
}

function ListHeroText({ list, children }: { list: List; children: React.ReactNode }) {
  const cm = useContextMenu(() => listMenu(list), list.name)
  return (
    <div className="list-hero-text" {...cm}>
      <h1 className="display">{list.name}</h1>
      {children}
    </div>
  )
}

function CategoryPill({ categoryName, icon, count }: { categoryName: string; icon: string; count: number }) {
  return (
    <div className="cat-row">
      <button className="cat-pill" onClick={() => openSheet((close) => <CategorySheet close={close} />)}>
        <span className="tile-sm accent"><Icon name={icon} size={16} /></span>
        <span>{categoryName}</span>
        <Icon name="chev-down" size={16} />
      </button>
      <span className="eyebrow">{count} list{count === 1 ? '' : 's'}</span>
    </div>
  )
}

function CategorySheet({ close }: { close: () => void }) {
  const reg = useRegistry()
  const idx = useIndex()
  return (
    <div className="dialog">
      <header>
        <h2 className="dlg-title">Categories</h2>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <p className="hint">Tap to open · right-click or long-press to rename, reorder or delete.</p>
      <div className="cat-list">
        {reg.tree.map((n) => (
          <CategoryRow key={n.category.id} node={n} close={close} packed={n.lists.map((l) => itemsOfList(idx, l.id))} />
        ))}
      </div>
      </div>
      <footer>
        <span className="grow" />
        <button className="btn ghost" onClick={() => { close(); openCategoryDialog() }}><Icon name="plus" size={18} /> New category</button>
        <button className="btn primary" disabled={!reg.tree.length} onClick={() => { close(); openListDialog({}) }}><Icon name="plus" size={18} /> New list</button>
      </footer>
    </div>
  )
}

function CategoryRow({ node, close, packed }: { node: ReturnType<typeof useRegistry>['tree'][number]; close: () => void; packed: { checked: boolean }[][] }) {
  const cm = useContextMenu(() => categoryMenu(node.category), node.category.name)
  const total = packed.reduce((a, l) => a + l.length, 0)
  const done = packed.reduce((a, l) => a + l.filter((i) => i.checked).length, 0)
  return (
    <div className="cat-item" {...cm}>
      <button
        className="cat-item-main"
        onClick={() => {
          close()
          if (node.lists[0]) go({ tab: 'gear', listId: node.lists[0].id })
          else openListDialog({ categoryId: node.category.id })
        }}
      >
        <span className="tile"><Icon name={node.category.icon ?? 'folder'} /></span>
        <span className="cat-item-text">
          <strong>{node.category.name}</strong>
          <span className="muted small">{node.lists.length ? node.lists.map((l) => l.name).join(' · ') : 'No lists yet — tap to add one'}</span>
        </span>
        <span className="mono small muted">{done}/{total}</span>
      </button>
      <button className="iconbtn small ghost" onClick={(e) => menuFromButton(e, categoryMenu(node.category), node.category.name)} aria-label="Category options">
        <Icon name="more" size={18} />
      </button>
    </div>
  )
}

let dragList: string | null = null

function ListCards({ lists, activeId, categoryId }: { lists: List[]; activeId: string; categoryId: string | null }) {
  const idx = useIndex()
  return (
    <div className="list-cards" role="tablist">
      {lists.map((l) => {
        const items = itemsOfList(idx, l.id)
        const done = items.filter((i) => i.checked).length
        return <ListCard key={l.id} l={l} active={l.id === activeId} done={done} total={items.length} lists={lists} />
      })}
      <button className="list-card add" onClick={() => openListDialog({ categoryId: categoryId ?? undefined })} aria-label="New list">
        <Icon name="plus" />
      </button>
    </div>
  )
}

function ListCard({ l, active, done, total, lists }: { l: List; active: boolean; done: number; total: number; lists: List[] }) {
  const cm = useContextMenu(() => listMenu(l), l.name)
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const el = ref.current
    const strip = el?.parentElement
    if (!active || !el || !strip) return
    const left = el.offsetLeft - strip.offsetLeft
    if (left < strip.scrollLeft || left + el.offsetWidth > strip.scrollLeft + strip.clientWidth)
      strip.scrollTo({ left: left - 16, behavior: 'smooth' })
  }, [active])
  const complete = total > 0 && done === total
  return (
    <button
      role="tab"
      aria-selected={active}
      className={`list-card ${active ? 'active' : ''} ${complete ? 'complete' : ''}`}
      onClick={() => go({ tab: 'gear', listId: l.id })}
      draggable
      onDragStart={() => (dragList = l.id)}
      onDragOver={(e) => dragList && dragList !== l.id && e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        if (!dragList || dragList === l.id) return
        const from = lists.findIndex((x) => x.id === dragList)
        const to = lists.findIndex((x) => x.id === l.id)
        const steps = Math.abs(to - from)
        for (let i = 0; i < steps; i++) moveList(dragList, to > from ? 'down' : 'up')
        dragList = null
      }}
      ref={ref}
      {...cm}
    >
      <span className="list-card-name">{l.name}</span>
      <span className="mono small">{done} / {total}</span>
    </button>
  )
}

function NoLists() {
  const reg = useRegistry()
  return (
    <div className="screen">
      <div className="empty big">
        <Icon name="backpack" size={36} />
        <h2 className="display">Blank slate</h2>
        <p>No gear lists yet. Start with a category, then add lists to it.</p>
        <div className="row gap-s">
          <button className="btn ghost" onClick={() => openCategoryDialog()}>New category</button>
          <button className="btn primary" disabled={!reg.tree.length} onClick={() => openListDialog({})}>New list</button>
        </div>
        <p className="muted small">Or restore the starter lists from Settings → Danger zone.</p>
      </div>
    </div>
  )
}
