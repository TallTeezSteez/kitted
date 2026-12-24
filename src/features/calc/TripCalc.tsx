import { useMemo, useState } from 'react'
import { CONDITION_BY_KEY, CONDITION_GROUPS, CONDITIONS } from '../../domain/conditions'
import { computePlan, neededThisTrip, presetFor, PRESETS } from '../../domain/plan'
import type { CalcState, ConditionKey, Item } from '../../domain/types'
import { getForecast, type Forecast } from '../../lib/remote'
import { addShopping, saveTrip, toggleItem } from '../../state/actions'
import { go } from '../../state/prefs'
import { itemsOfList, useIndex, useRegistry } from '../../state/registry'
import { DEFAULT_SETTINGS, patchSettings, useStore } from '../../state/store'
import { Icon } from '../../ui/Icon'
import { confirmDialog, openSheet, toast } from '../../ui/overlay'
import { openRules } from '../settings/Rules'
import { CalcHeader } from './CalcHeader'

export function setCalc(p: Partial<CalcState>) {
  patchSettings({ calc: { ...useStore.getState().settings.calc, ...p } })
}
export function setCondition(k: ConditionKey, v: boolean) {
  const c = useStore.getState().settings.calc
  setCalc({ conditions: { ...c.conditions, [k]: v } })
}

export function TripCalc() {
  const calc = useStore((s) => s.settings.calc)
  const rules = useStore((s) => s.t.rules)
  const plan = useMemo(() => computePlan(calc), [calc])
  const { shape } = plan
  const reg = useRegistry()
  const idx = useIndex()

  // gear flagged by an active condition, across all gear lists
  const flagged = useMemo(() => {
    const out: { item: Item; list: string; listId: string }[] = []
    for (const l of reg.gearLists)
      for (const i of itemsOfList(idx, l.id))
        if (i.condition && neededThisTrip(i, shape)) out.push({ item: i, list: l.name, listId: l.id })
    return out.sort((a, b) => Number(a.item.checked) - Number(b.item.checked))
  }, [reg, idx, shape])

  const reminders = Object.values(rules)
    .filter((r) => r.enabled && (r.condition === 'always' || shape.on(r.condition)))
    .sort((a, b) => a.position - b.position)

  const preset = calc.preset
  const lengthLabel = shape.nights === 0 ? 'a day trip' : `${shape.nights} night${shape.nights > 1 ? 's' : ''}`

  return (
    <div className="screen calc">
      <CalcHeader
        tool="trip"
        onReset={async () => {
          if (await confirmDialog({ title: 'Start over?', body: 'Resets trip length and every checkbox to defaults.', confirm: 'Reset' }))
            patchSettings({ calc: DEFAULT_SETTINGS.calc })
        }}
      />
      <h1 className="display lg">What does this trip need?</h1>

      <h2 className="q">How long’s the trip?</h2>
      <div className="preset-grid">
        {PRESETS.map((p) => (
          <button key={p.key} className={`preset ${preset === p.key ? 'on' : ''}`} onClick={() => setCalc({ preset: p.key, nights: p.nights })} aria-pressed={preset === p.key}>
            <span className="tile"><Icon name={p.icon} size={18} /></span>
            <span>
              <strong>{p.label}</strong>
              <span className="sub">{p.nights === 0 ? p.sub : `${p.sub} · ${p.nights} night${p.nights > 1 ? 's' : ''}`}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="stepper-grid">
        <Stepper label="Nights" value={calc.nights} min={0} max={30} onChange={(n) => setCalc({ nights: n, preset: presetFor(n) })} />
        <Stepper label="Kids" value={calc.kidsCount} min={1} max={8} disabled={!shape.on('kids')} onChange={(n) => setCalc({ kidsCount: n })} />
      </div>

      <h2 className="q">Anything special?</h2>
      {CONDITION_GROUPS.map((g) => (
        <div key={g.key} className="cond-group">
          <div className="eyebrow">{g.label}</div>
          <div className="chips">
            {CONDITIONS.filter((c) => c.group === g.key).map((c) => {
              const on = !!calc.conditions[c.key]
              return (
                <button key={c.key} className={`fchip lg ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setCondition(c.key, !on)}>
                  {on && <Icon name="check" size={16} />} {c.question}
                </button>
              )
            })}
          </div>
        </div>
      ))}

      <div className="hero-card">
        <p className="hero-lead">For {lengthLabel}, {shape.people} {shape.people === 1 ? 'person' : 'people'}, you’ll need about</p>
        <div className="hero-grid">
          {plan.supplies.slice(0, 4).map((s) => (
            <div key={s.key}>
              <div className="big mono">{s.value}<small>{s.unit}</small></div>
              <div className="hero-sub">{s.label.toLowerCase()} · {s.detail}</div>
            </div>
          ))}
        </div>
        {plan.supplies.length > 4 && (
          <div className="hero-extra">
            {plan.supplies.slice(4).map((s) => (
              <span key={s.key}><b className="mono">{s.value}</b> {s.unit} {s.label.toLowerCase()}</span>
            ))}
          </div>
        )}
        <div className="hero-meals">
          {plan.meals.map((m) => (
            <button key={m.key} onClick={() => go({ tab: 'plan', tool: 'menu' })}>
              <b className="mono">{m.value}</b> {m.label.toLowerCase()}
            </button>
          ))}
        </div>
        <div className="hero-actions">
          <button
            className="btn primary wide"
            onClick={() => {
              for (const s of plan.supplies) if (s.shop) addShopping(s.shop, { qty: s.value, source: 'Trip calculator' })
              for (const r of reminders) if (r.add_to_shopping) addShopping(r.message, { source: 'Rule' })
              toast('Supplies added to your shopping list', { label: 'View', run: () => go({ tab: 'plan', tool: 'shopping' }) })
            }}
          >
            <Icon name="cart" size={18} /> ADD SUPPLIES TO SHOPPING LIST
          </button>
          <button className="btn ghost wide" onClick={() => openSheet((close) => <SaveTrip close={close} />)}>
            <Icon name="history" size={18} /> Save this trip
          </button>
        </div>
      </div>

      <WeatherCard days={shape.days} />

      <div className="card">
        <div className="card-head">
          <h3 className="eyebrow">Gear flagged for this trip</h3>
          <span className="count-pill">{flagged.filter((f) => f.item.checked).length} of {flagged.length}</span>
        </div>
        {flagged.length ? (
          <div className="flag-list">
            {flagged.map(({ item, list, listId }) => (
              <div key={item.id} className={`flag ${item.checked ? 'checked' : ''}`}>
                <button className="check sm" onClick={() => toggleItem(item.id)} aria-label={`Pack ${item.name}`}>
                  {item.checked && <Icon name="check" size={14} strokeWidth={3} />}
                </button>
                <span className="flag-name">{item.name}{item.qty > 1 && <span className="qty">×{item.qty}</span>}</span>
                <span className="cond">{CONDITION_BY_KEY[item.condition!]?.tag}</span>
                <button className="btn link small" onClick={() => go({ tab: 'gear', listId })}>{list}</button>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">Turn on a condition above to see the gear tagged for it. Tag any item with “Needed when…” in its details.</p>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <h3 className="eyebrow">Reminders</h3>
          <button className="btn link" onClick={openRules}>Manage rules</button>
        </div>
        {reminders.length ? (
          <ul className="reminders">
            {reminders.map((r) => (
              <li key={r.id}><Icon name="bell" size={16} /> {r.message} <span className="muted small">{r.condition === 'always' ? 'every trip' : CONDITION_BY_KEY[r.condition]?.tag}</span></li>
            ))}
          </ul>
        ) : (
          <p className="muted small">No reminders for these conditions. Rules let you add things like “Charge the trail cams” when a condition is on.</p>
        )}
      </div>

      <div className="card link-card">
        <button className="pick" onClick={() => go({ tab: 'plan', tool: 'menu' })}><Icon name="utensils" size={18} /><span>Camp menu for this trip</span><Icon name="chev-right" size={18} /></button>
        <button className="pick" onClick={() => go({ tab: 'plan', tool: 'packing' })}><Icon name="shirt" size={18} /><span>Packing list for this trip</span><Icon name="chev-right" size={18} /></button>
        <button className="pick" onClick={() => go({ tab: 'calc', tool: 'gas' })}><Icon name="fuel" size={18} /><span>Fuel for the drive</span><Icon name="chev-right" size={18} /></button>
      </div>
    </div>
  )
}

export function Stepper({ label, value, min = 0, max = 99, onChange, disabled }: { label: string; value: number; min?: number; max?: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div className={`stepper-card ${disabled ? 'disabled' : ''}`}>
      <span className="stepper-label">{label} <b className="mono">{value}</b></span>
      <div className="row gap-s">
        <button className="round-btn" disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, value - 1))} aria-label={`Fewer ${label}`}><Icon name="minus" size={18} /></button>
        <button className="round-btn" disabled={disabled || value >= max} onClick={() => onChange(Math.min(max, value + 1))} aria-label={`More ${label}`}><Icon name="plus" size={18} /></button>
      </div>
    </div>
  )
}

function SaveTrip({ close }: { close: () => void }) {
  const [name, setName] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  return (
    <form
      className="dialog"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        saveTrip(name.trim(), date || null)
        close()
        toast('Trip saved', { label: 'History', run: () => go({ tab: 'plan', tool: 'history' }) })
      }}
    >
      <header>
        <h2 className="dlg-title">Save this trip</h2>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <p className="hint">Saves the calculator, fuel numbers, and what’s checked on your Camp Menu and Packing List.</p>
      <label className="formfield"><span>Name</span><input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Opening weekend elk" /></label>
      <label className="formfield"><span>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      <footer>
        <span className="grow" />
        <button type="button" className="btn ghost" onClick={close}>Cancel</button>
        <button type="submit" className="btn primary" disabled={!name.trim()}>Save trip</button>
      </footer>
    </form>
  )
}

function WeatherCard({ days }: { days: number }) {
  const zip = useStore((s) => s.settings.zip)
  const owmKey = useStore((s) => s.settings.owm_key)
  const destZip = useStore((s) => s.settings.calc.destZip)
  const conditions = useStore((s) => s.settings.calc.conditions)
  const [where, setWhere] = useState(destZip ?? '')
  const [fc, setFc] = useState<Forecast | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const effective = where.trim() || zip || ''

  const load = async () => {
    if (!effective) return setErr('Enter a zip code here, or save yours in Settings → Pricing & Weather.')
    setBusy(true)
    setErr(null)
    try {
      setCalc({ destZip: where.trim() || undefined })
      setFc(await getForecast(effective, owmKey, Math.min(7, days)))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const suggest: ConditionKey[] = []
  if (fc) {
    const d = fc.days.slice(0, Math.max(1, days))
    if (d.some((x) => x.rain || x.pop >= 0.4) && !conditions.rain) suggest.push('rain')
    if (d.some((x) => x.snow) && !conditions.snow) suggest.push('snow')
    if (d.some((x) => x.hi >= 85) && !conditions.sun) suggest.push('sun')
  }

  return (
    <div className="card">
      <div className="card-head">
        <h3 className="eyebrow"><Icon name="cloud" size={16} /> Forecast</h3>
        <span className="muted small">{owmKey ? 'OpenWeatherMap' : 'search-based estimate'}</span>
      </div>
      <div className="inline-add">
        <input inputMode="numeric" placeholder={zip ? `Your zip (${zip}) — or trip zip` : 'Trip zip code'} value={where} onChange={(e) => setWhere(e.target.value)} />
        <button className="btn soft" onClick={load} disabled={busy}>{busy ? 'Loading…' : 'Get forecast'}</button>
      </div>
      {err && <p className="hint error">{err}</p>}
      {fc && (
        <>
          {fc.place && <p className="muted small">{fc.place}{fc.source === 'estimate' ? ' · estimate, not a live forecast' : ''}</p>}
          <div className="forecast">
            {fc.days.map((d) => (
              <div key={d.date} className="fday">
                <span className="eyebrow">{new Date(d.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })}</span>
                <Icon name={d.snow ? 'snow' : d.rain || d.pop >= 0.4 ? 'droplet' : d.hi >= 85 ? 'sun' : 'cloud'} size={20} />
                <span className="mono">{d.hi}°/{d.lo}°</span>
                <span className="muted small">{Math.round(d.pop * 100)}%</span>
              </div>
            ))}
          </div>
          {fc.note && <p className="hint">{fc.note}</p>}
          {suggest.length > 0 && (
            <div className="suggest">
              <span>Forecast suggests:</span>
              {suggest.map((k) => (
                <button key={k} className="fchip" onClick={() => setCondition(k, true)}><Icon name="plus" size={14} /> {CONDITION_BY_KEY[k].question}</button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
