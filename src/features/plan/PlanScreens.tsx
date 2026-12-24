import { useMemo, useState } from 'react'
import { CONDITION_BY_KEY } from '../../domain/conditions'
import { computePlan, tripShape } from '../../domain/plan'
import type { ConditionKey, Item, List, Section, Trip } from '../../domain/types'
import { money, parseNum, plural } from '../../lib/format'
import { estimate } from '../../lib/remote'
import {
  addSection, addShopping, deleteShopping, deleteTrip, loadTrip, moveShopping, saveTrip,
  setListChecked, updateShopping,
} from '../../state/actions'
import { go } from '../../state/prefs'
import { itemsOfList, useIndex, useRegistry } from '../../state/registry'
import { patch, put, useStore } from '../../state/store'
import { Fab } from '../../ui/Fab'
import { Icon } from '../../ui/Icon'
import { confirmDialog, menuFromButton, promptDialog, toast, useContextMenu, type MenuItem } from '../../ui/overlay'
import { openAddItem } from '../items/AddItem'
import { ListBody } from '../items/ListBody'
import { listMenu } from '../gear/structureMenus'
import { Toggle } from '../../ui/Toggle'

type Tool = 'menu' | 'packing' | 'shopping' | 'history'

function PlanHeader({ tool }: { tool: Tool }) {
  const tabs: [Tool, string][] = [['menu', 'Menu'], ['packing', 'Packing'], ['shopping', 'Shopping'], ['history', 'History']]
  return (
    <>
      <div className="screen-top">
        <button className="iconbtn" onClick={() => go({ tab: 'gear' })} aria-label="Back to gear"><Icon name="chev-left" /></button>
        <span className="eyebrow">Trip plan</span>
        <button className="btn link strong" onClick={() => go({ tab: 'calc', tool: 'trip' })}>Trip calc</button>
      </div>
      <div className="segmented" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tool === k} className={tool === k ? 'on' : ''} onClick={() => go({ tab: 'plan', tool: k })}>{label}</button>
        ))}
      </div>
    </>
  )
}

export function PlanScreen({ tool }: { tool: Tool }) {
  return (
    <div className="screen plan">
      <PlanHeader tool={tool} />
      {tool === 'menu' && <CampMenu />}
      {tool === 'packing' && <PackingList />}
      {tool === 'shopping' && <ShoppingList />}
      {tool === 'history' && <TripHistory />}
    </div>
  )
}

function TripSummary() {
  const calc = useStore((s) => s.settings.calc)
  const shape = tripShape(calc)
  const active = (Object.keys(calc.conditions) as ConditionKey[]).filter((k) => calc.conditions[k])
  return (
    <button className="trip-summary" onClick={() => go({ tab: 'calc', tool: 'trip' })}>
      <span className="mono">{shape.nights === 0 ? 'DAY TRIP' : `${plural(shape.nights, 'NIGHT')}`} · {plural(shape.people, 'PERSON', 'PEOPLE')}</span>
      <span className="tags">{active.map((k) => <span key={k} className="cond">{CONDITION_BY_KEY[k]?.tag}</span>)}</span>
      <Icon name="edit" size={16} />
    </button>
  )
}

function SystemListHeader({ list, title, sub, children }: { list: List; title: string; sub: string; children?: React.ReactNode }) {
  const cm = useContextMenu(() => listMenu(list), list.name)
  return (
    <div className="plan-head" {...cm}>
      <div>
        <h1 className="display">{title}</h1>
        <p className="muted">{sub}</p>
      </div>
      <button className="iconbtn ghost" onClick={(e) => menuFromButton(e, listMenu(list), list.name)} aria-label="List options"><Icon name="more" /></button>
      {children}
    </div>
  )
}

// ─── Camp Menu ────────────────────────────────────────────────
const MEAL_MATCH: Record<'breakfast' | 'lunch' | 'dinner', RegExp> = {
  breakfast: /breakfast/i,
  lunch: /lunch/i,
  dinner: /dinner|supper/i,
}

function CampMenu() {
  const reg = useRegistry()
  const idx = useIndex()
  const calc = useStore((s) => s.settings.calc)
  const plan = useMemo(() => computePlan(calc), [calc])
  const [view, setView] = useState<'menu' | 'days'>('menu')
  const [only, setOnly] = useState<string | null>(null)
  const list = reg.system.campmenu
  if (!list) return <MissingSystem name="Camp Menu" system="campmenu" />
  const sections = idx.sectionsByList[list.id] ?? []
  const chosen = itemsOfList(idx, list.id).filter((i) => i.checked)

  return (
    <>
      <SystemListHeader list={list} title="Camp Menu" sub="Check the meals you’re bringing. Right-click any meal to edit its details, price or ingredients." />
      <TripSummary />
      <div className="meal-counts">
        {plan.meals.map((m) => (
          <div key={m.key} className="meal-count">
            <b className="mono">{m.value}</b>
            <span>{m.label}</span>
            <span className="muted small">{m.detail}</span>
          </div>
        ))}
      </div>

      <div className="row between wrap gap-s">
        <div className="segmented small">
          <button className={view === 'menu' ? 'on' : ''} onClick={() => setView('menu')}>Menu</button>
          <button className={view === 'days' ? 'on' : ''} onClick={() => setView('days')}>By day</button>
        </div>
        <div className="row gap-s">
          <button
            className="btn soft small"
            disabled={!chosen.length}
            onClick={() => {
              for (const i of chosen) addShopping(i.name, { qty: i.qty, price: i.price, source: 'Camp menu' })
              toast(`${plural(chosen.length, 'meal')} added to shopping list`, { label: 'View', run: () => go({ tab: 'plan', tool: 'shopping' }) })
            }}
          >
            <Icon name="cart" size={16} /> Shop menu
          </button>
          <button className="btn ghost small" onClick={() => setListChecked(list.id, false)}>Clear</button>
        </div>
      </div>

      {view === 'menu' ? (
        <>
          <div className="chips filter-row">
            <button className={`fchip ${!only ? 'on' : ''}`} onClick={() => setOnly(null)}>All</button>
            {sections.map((s) => (
              <button key={s.id} className={`fchip ${only === s.id ? 'on' : ''}`} onClick={() => setOnly(only === s.id ? null : s.id)}>{s.name}</button>
            ))}
          </div>
          <ListBody listId={list.id} onlySections={only ? new Set([only]) : undefined} shape={tripShape(calc)} emptyHint="Your camp menu is empty." />
          <Fab onClick={() => openAddItem(list.id, only ?? undefined)} label="Add meal" />
        </>
      ) : (
        <DayPlan sections={sections} idx={idx} nights={plan.shape.nights} />
      )}
    </>
  )
}

function DayPlan({ sections, idx, nights }: { sections: Section[]; idx: ReturnType<typeof useIndex>; nights: number }) {
  const pick = (meal: keyof typeof MEAL_MATCH) => {
    const secs = sections.filter((s) => MEAL_MATCH[meal].test(s.name))
    return secs.flatMap((s) => idx.itemsBySection[s.id] ?? []).filter((i) => i.checked)
  }
  const pools = { breakfast: pick('breakfast'), lunch: pick('lunch'), dinner: pick('dinner') }
  const days = nights + 1
  const at = (pool: Item[], n: number) => (pool.length ? pool[n % pool.length].name : null)
  return (
    <div className="day-plan">
      {Array.from({ length: days }, (_, d) => (
        <div key={d} className="card day">
          <div className="eyebrow">Day {d + 1}</div>
          <MealSlot label="Breakfast" name={d === 0 ? null : at(pools.breakfast, d - 1)} skip={d === 0 ? 'at home / on the road' : undefined} />
          <MealSlot label="Lunch" name={at(pools.lunch, d)} />
          <MealSlot label="Dinner" name={d < nights ? at(pools.dinner, d) : null} skip={d >= nights ? 'heading home' : undefined} />
        </div>
      ))}
      {!pools.breakfast.length && !pools.lunch.length && !pools.dinner.length && (
        <p className="hint">Check some meals on the Menu view and they’ll rotate through the days here.</p>
      )}
    </div>
  )
}

function MealSlot({ label, name, skip }: { label: string; name: string | null; skip?: string }) {
  return (
    <div className="meal-slot">
      <span className="muted small">{label}</span>
      <span className={name ? '' : 'muted'}>{name ?? skip ?? 'Pick a meal'}</span>
    </div>
  )
}

// ─── Packing ──────────────────────────────────────────────────
function PackingList() {
  const reg = useRegistry()
  const idx = useIndex()
  const calc = useStore((s) => s.settings.calc)
  const shape = useMemo(() => tripShape(calc), [calc])
  const [onlyTrip, setOnlyTrip] = useState(true)
  const list = reg.system.packing
  if (!list) return <MissingSystem name="Packing List" system="packing" />
  const items = itemsOfList(idx, list.id)
  const packed = items.filter((i) => i.checked).length
  return (
    <>
      <SystemListHeader list={list} title="Packing List" sub="Clothes and personal items. Quantities follow trip length; items for conditions that are off are hidden or dimmed." />
      <TripSummary />
      <div className="row between wrap gap-s">
        <span className="mono small">{packed}/{items.length} PACKED</span>
        <div className="row gap-s">
          <label className="switch-row compact">
            <span>Only this trip</span>
            <Toggle inLabel checked={onlyTrip} onChange={(e) => setOnlyTrip(e.target.checked)} />
          </label>
          <button className="btn ghost small" onClick={() => setListChecked(list.id, false)}><Icon name="reset" size={16} /> Reset</button>
        </div>
      </div>
      <ListBody listId={list.id} shape={shape} filter={onlyTrip ? 'trip' : 'all'} emptyHint="Nothing to pack yet." />
      <Fab onClick={() => openAddItem(list.id)} label="Add item" />
    </>
  )
}

function MissingSystem({ name, system }: { name: string; system: 'campmenu' | 'packing' }) {
  return (
    <div className="empty">
      <p>{name} isn’t set up on this account.</p>
      <button className="btn primary" onClick={() => {
        const id = crypto.randomUUID()
        put('lists', [{ id, category_id: null, name, kind: 'gear', system, position: 1, builtin_key: system, deleted_at: null }])
        addSection(id, 'General')
      }}>Create it</button>
    </div>
  )
}

// ─── Shopping ─────────────────────────────────────────────────
function ShoppingList() {
  const rows = useStore((s) => s.t.shopping_items)
  const zip = useStore((s) => s.settings.zip)
  const items = Object.values(rows).sort((a, b) => Number(a.in_cart) - Number(b.in_cart) || a.position - b.position)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const total = items.reduce((a, i) => a + (i.price ?? 0) * i.qty, 0)
  const inCart = items.filter((i) => i.in_cart)
  const cartTotal = inCart.reduce((a, i) => a + (i.price ?? 0) * i.qty, 0)
  const unpriced = items.filter((i) => i.price == null && !i.in_cart)

  const estimatePrices = async () => {
    setBusy(true)
    try {
      const res = await estimate<{ prices: { name: string; price: number }[] }>('grocery', { zip: zip || null, items: unpriced.map((i) => i.name) })
      let n = 0
      for (const p of res.prices ?? []) {
        const row = unpriced.find((i) => i.name.toLowerCase() === p.name.toLowerCase())
        if (row && p.price > 0) { updateShopping(row.id, { price: p.price }); n++ }
      }
      toast(`Estimated ${plural(n, 'price')}${zip ? '' : ' (national averages)'}`)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="plan-head">
        <div>
          <h1 className="display">Shopping List</h1>
          <p className="muted">From your trip plan, menu, and anything tagged with a price. Check things off as they go in the cart.</p>
        </div>
      </div>
      <div className="totals card">
        <div><span className="muted small">Estimated</span><b className="mono">{money(total)}</b></div>
        <div><span className="muted small">In cart</span><b className="mono">{money(cartTotal)}</b></div>
        <div><span className="muted small">Items</span><b className="mono">{inCart.length}/{items.length}</b></div>
      </div>
      <form className="inline-add" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { addShopping(name.trim(), { source: 'Added by hand' }); setName('') } }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add something to buy…" />
        <button className="btn primary" type="submit" disabled={!name.trim()}><Icon name="plus" size={18} /> Add</button>
      </form>
      <div className="row gap-s wrap">
        {unpriced.length > 0 && <button className="btn soft small" onClick={estimatePrices} disabled={busy}><Icon name="sparkle" size={16} /> {busy ? 'Estimating…' : `Estimate ${plural(unpriced.length, 'price')}`}</button>}
        {inCart.length > 0 && <button className="btn ghost small" onClick={() => deleteShopping(inCart.map((i) => i.id))}><Icon name="trash" size={16} /> Clear {inCart.length} in cart</button>}
      </div>
      <div className="items shop">
        {items.map((i) => <ShopRow key={i.id} id={i.id} />)}
        {!items.length && <div className="empty"><Icon name="cart" size={28} /><p>Nothing to buy. Add supplies from the Trip Calculator, your Camp Menu, or any item with a price.</p></div>}
      </div>
    </>
  )
}

function ShopRow({ id }: { id: string }) {
  const i = useStore((s) => s.t.shopping_items[id])
  const [price, setPrice] = useState(i?.price?.toString() ?? '')
  const menu = (): MenuItem[] => [
    { label: 'Rename', icon: 'edit', onSelect: async () => { const n = await promptDialog({ title: 'Rename', value: i.name }); if (n) updateShopping(id, { name: n }) } },
    { label: 'Quantity +1', icon: 'plus', onSelect: () => updateShopping(id, { qty: i.qty + 1 }) },
    { label: 'Quantity −1', icon: 'minus', disabled: i.qty <= 1, onSelect: () => updateShopping(id, { qty: i.qty - 1 }) },
    { label: 'Move up', icon: 'up', onSelect: () => moveShopping(id, 'up') },
    { label: 'Move down', icon: 'down', onSelect: () => moveShopping(id, 'down') },
    'sep',
    { label: 'Remove', icon: 'trash', danger: true, onSelect: () => deleteShopping([id]) },
  ]
  const cm = useContextMenu(menu, i?.name)
  if (!i) return null
  return (
    <div className={`item ${i.in_cart ? 'checked' : ''}`} {...cm} onClick={() => updateShopping(id, { in_cart: !i.in_cart })} role="checkbox" aria-checked={i.in_cart} tabIndex={0}>
      <span className="check">{i.in_cart && <Icon name="check" size={16} strokeWidth={3} />}</span>
      <div className="item-main">
        <div className="item-name"><span className="name">{i.name}</span>{i.qty > 1 && <span className="qty">×{i.qty}</span>}</div>
        {i.source && <div className="item-meta"><span>{i.source}</span></div>}
      </div>
      <input
        className="price-input mono"
        inputMode="decimal"
        value={price}
        placeholder="$"
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setPrice(e.target.value)}
        onBlur={() => updateShopping(id, { price: parseNum(price) })}
        aria-label={`Price for ${i.name}`}
      />
      <button className="iconbtn small ghost" onClick={(e) => menuFromButton(e, menu(), i.name)} aria-label="Options"><Icon name="more" size={18} /></button>
    </div>
  )
}

// ─── History ──────────────────────────────────────────────────
function TripHistory() {
  const trips = useStore((s) => s.t.trips)
  const list = Object.values(trips).sort((a, b) => (b.trip_date ?? b.created_at).localeCompare(a.trip_date ?? a.created_at))
  return (
    <>
      <div className="plan-head">
        <div>
          <h1 className="display">Trip History</h1>
          <p className="muted">Load a saved trip to put the calculator, fuel numbers, Camp Menu and Packing List back the way they were.</p>
        </div>
      </div>
      {!list.length && (
        <div className="empty">
          <Icon name="history" size={28} />
          <p>No saved trips yet.</p>
          <button className="btn primary" onClick={() => go({ tab: 'calc', tool: 'trip' })}>Plan a trip</button>
        </div>
      )}
      <div className="trips">{list.map((t) => <TripCard key={t.id} t={t} />)}</div>
    </>
  )
}

function TripCard({ t }: { t: Trip }) {
  const shape = tripShape(t.config.calc)
  const tags = (Object.keys(t.config.calc.conditions) as ConditionKey[]).filter((k) => t.config.calc.conditions[k])
  const load = async () => {
    if (await confirmDialog({ title: `Load “${t.name}”?`, body: 'Replaces the current Trip Calculator, Gas Calculator, Camp Menu and Packing List selections.', confirm: 'Load trip' })) {
      loadTrip(t.id)
      toast(`Loaded “${t.name}”`)
      go({ tab: 'calc', tool: 'trip' })
    }
  }
  const menu = (): MenuItem[] => [
    { label: 'Load this trip', icon: 'download', onSelect: () => load() },
    { label: 'Overwrite with current plan', icon: 'history', onSelect: async () => { if (await confirmDialog({ title: `Update “${t.name}”?`, body: 'Saves the current calculator, menu and packing checks into this trip.', confirm: 'Update' })) { saveTrip(t.name, t.trip_date, t.id); toast('Trip updated') } } },
    { label: 'Rename', icon: 'edit', onSelect: async () => { const n = await promptDialog({ title: 'Rename trip', value: t.name }); if (n) saveTripMeta(t, { name: n }) } },
    'sep',
    { label: 'Delete', icon: 'trash', danger: true, onSelect: async () => { if (await confirmDialog({ title: `Delete “${t.name}”?`, confirm: 'Delete', danger: true })) deleteTrip(t.id) } },
  ]
  const cm = useContextMenu(menu, t.name)
  return (
    <div className="card trip" {...cm}>
      <div className="trip-main">
        <div className="eyebrow">{t.trip_date ? new Date(t.trip_date + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date'}</div>
        <h3 className="trip-name">{t.name}</h3>
        <div className="mono small">{shape.nights === 0 ? 'DAY TRIP' : plural(shape.nights, 'NIGHT')} · {plural(shape.people, 'PERSON', 'PEOPLE')} · {plural(t.config.menuChecked?.length ?? 0, 'MEAL')}</div>
        <div className="tags">{tags.map((k) => <span key={k} className="cond">{CONDITION_BY_KEY[k]?.tag}</span>)}</div>
      </div>
      <div className="trip-actions">
        <button className="btn primary small" onClick={load}>Load</button>
        <button className="iconbtn small ghost" onClick={(e) => menuFromButton(e, menu(), t.name)} aria-label="Trip options"><Icon name="more" size={18} /></button>
      </div>
    </div>
  )
}

const saveTripMeta = (t: Trip, p: Partial<Trip>) => patch('trips', t.id, p)
