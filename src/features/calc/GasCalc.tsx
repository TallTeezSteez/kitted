import { useMemo, useState } from 'react'
import { computeGas } from '../../domain/plan'
import type { GasState, Vehicles } from '../../domain/types'
import { money, parseNum } from '../../lib/format'
import { estimate, routeMiles } from '../../lib/remote'
import { patchSettings, useStore } from '../../state/store'
import { DecimalInput } from '../../ui/DecimalInput'
import { Icon } from '../../ui/Icon'
import { confirmDialog, toast } from '../../ui/overlay'
import { CalcHeader } from './CalcHeader'
import { setCondition } from './TripCalc'
import { Toggle } from '../../ui/Toggle'

const setGas = (p: Partial<GasState>) => patchSettings({ gas: { ...useStore.getState().settings.gas, ...p } })
function setVehicle<K extends keyof Vehicles>(k: K, p: Partial<Vehicles[K]>) {
  const v = useStore.getState().settings.vehicles
  patchSettings({ vehicles: { ...v, [k]: { ...v[k], ...p } } })
}

export function GasCalc() {
  const gas = useStore((s) => s.settings.gas)
  const v = useStore((s) => s.settings.vehicles)
  const zip = useStore((s) => s.settings.zip)
  const towSxs = useStore((s) => !!s.settings.calc.conditions.towSxs)
  const towHauler = useStore((s) => !!s.settings.calc.conditions.towHauler)
  const r = useMemo(() => computeGas(gas, v, towSxs, towHauler), [gas, v, towSxs, towHauler])
  const [from, setFrom] = useState(gas.from ?? '')
  const [to, setTo] = useState(gas.to ?? '')
  const [busy, setBusy] = useState<string | null>(null)
  const [showVehicles, setShowVehicles] = useState(false)

  const lookup = async () => {
    if (!from.trim() || !to.trim()) return toast('Enter where you’re leaving from and heading to')
    setBusy('route')
    try {
      const res = await routeMiles(from.trim(), to.trim())
      setGas({ from: from.trim(), to: to.trim(), miles: res.miles })
      toast(`${res.fromName} → ${res.toName}: ${res.miles} mi`)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const fetchPrice = async (which: 'truck' | 'sxs') => {
    setBusy(which)
    try {
      const fuel = which === 'truck' ? v.truck.fuel : v.sxs.fuel
      const res = await estimate<{ price: number; source?: string; location?: string }>('fuel', { fuel, zip: zip || null })
      if (which === 'truck') setGas({ price: res.price, priceSource: res.source })
      else setGas({ sxsPrice: res.price })
      toast(`${fuel === 'diesel' ? 'Diesel' : 'Gas'} ≈ ${money(res.price)}/gal ${res.location ? `near ${res.location}` : zip ? '' : '(national average)'}`)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="screen calc">
      <CalcHeader
        tool="gas"
        onReset={async () => {
          if (await confirmDialog({ title: 'Start over?', body: 'Clears the route, distance and prices. Your vehicle numbers stay.', confirm: 'Reset' })) {
            patchSettings({ gas: {} })
            setFrom('')
            setTo('')
          }
        }}
      />
      <h1 className="display lg">How much fuel will it take?</h1>

      <h2 className="q">Where to?</h2>
      <div className="card form-card">
        <div className="field-row">
          <label className="formfield"><span>From</span><input value={from} placeholder="City, state or zip" onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="formfield"><span>To</span><input value={to} placeholder="Trailhead, town or zip" onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <button className="btn soft" onClick={lookup} disabled={busy === 'route'}>
          <Icon name="pin" size={18} /> {busy === 'route' ? 'Looking up…' : 'Look up distance'}
        </button>
        <div className="field-row">
          <label className="formfield">
            <span>One-way miles</span>
            <DecimalInput value={gas.miles} placeholder="or type it" onChange={(n) => setGas({ miles: n })} />
          </label>
          <label className="switch-row compact">
            <span>Round trip</span>
            <Toggle inLabel checked={gas.roundTrip !== false} onChange={(e) => setGas({ roundTrip: e.target.checked })} />
          </label>
        </div>
      </div>

      <h2 className="q">Towing?</h2>
      <div className="chips">
        <button className={`fchip lg ${towSxs ? 'on' : ''}`} aria-pressed={towSxs} onClick={() => setCondition('towSxs', !towSxs)}>
          {towSxs && <Icon name="check" size={16} />} Towing side-by-side + trailer?
        </button>
        <button className={`fchip lg ${towHauler ? 'on' : ''}`} aria-pressed={towHauler} onClick={() => setCondition('towHauler', !towHauler)}>
          {towHauler && <Icon name="check" size={16} />} Towing Toy Hauler?
        </button>
      </div>
      <p className="hint">Same switches as the Trip Calculator — change them in either place.</p>

      <h2 className="q">Fuel price</h2>
      <div className="card form-card">
        <div className="field-row">
          <label className="formfield">
            <span>Truck · {v.truck.fuel} $/gal</span>
            <DecimalInput value={gas.price} placeholder="$0.00" onChange={(n) => setGas({ price: n, priceSource: undefined })} />
          </label>
          <button className="btn soft self-end" onClick={() => fetchPrice('truck')} disabled={busy === 'truck'}>
            {busy === 'truck' ? 'Checking…' : 'Local price'}
          </button>
        </div>
        <p className="hint">{zip ? `Uses your zip (${zip}) from Settings.` : 'No zip saved — prices are a national estimate. Add yours in Settings → Pricing & Weather.'}</p>
      </div>

      <div className="hero-card">
        <p className="hero-lead">
          {r.miles ? `${r.miles.toLocaleString()} mi ${gas.roundTrip === false ? 'one way' : 'round trip'} at ${r.mpg} mpg (${r.mpgNote})` : 'Enter a distance to see the numbers'}
        </p>
        <div className="hero-grid">
          <div><div className="big mono">{r.gallons ? r.gallons.toFixed(1) : '—'}<small>gal</small></div><div className="hero-sub">{v.truck.fuel}</div></div>
          <div><div className="big mono">{r.cost != null && r.miles ? money(r.cost, 0) : '—'}</div><div className="hero-sub">fuel cost{gas.roundTrip === false ? '' : `, ${money((r.cost ?? 0) / 2, 0)} each way`}</div></div>
          <div><div className="big mono">{Math.round(r.range)}<small>mi</small></div><div className="hero-sub">range per tank ({v.truck.tank} gal)</div></div>
          <div><div className="big mono">{r.fills}</div><div className="hero-sub">fuel stops needed</div></div>
        </div>
      </div>

      <h2 className="q">Side-by-side on the trail</h2>
      <div className="card form-card">
        <div className="field-row">
          <label className="formfield"><span>Trail miles</span><DecimalInput value={gas.sxsMiles} placeholder="0" onChange={(n) => setGas({ sxsMiles: n })} /></label>
          <label className="formfield"><span>{v.sxs.fuel} $/gal</span><DecimalInput value={gas.sxsPrice} placeholder="$0.00" onChange={(n) => setGas({ sxsPrice: n })} /></label>
        </div>
        {!!gas.sxsMiles && (
          <p className="mono result-line">
            {r.sxsGallons.toFixed(1)} gal · {r.sxsTanks.toFixed(1)} tanks ({v.sxs.tank} gal){r.sxsCost != null ? ` · ${money(r.sxsCost)}` : ''}
            {r.sxsTanks > 1 && <span className="muted"> — bring a fuel can</span>}
          </p>
        )}
      </div>

      <button className="disclosure" onClick={() => setShowVehicles(!showVehicles)} aria-expanded={showVehicles}>
        <Icon name="truck" size={18} /> Vehicle numbers <Icon name={showVehicles ? 'chev-up' : 'chev-down'} size={18} />
      </button>
      {showVehicles && (
        <div className="card form-card">
          <div className="eyebrow">Truck</div>
          <label className="formfield"><span>Label</span><input value={v.truck.label} onChange={(e) => setVehicle('truck', { label: e.target.value })} /></label>
          <div className="field-row three">
            <NumField label="MPG" value={v.truck.mpg} onChange={(n) => setVehicle('truck', { mpg: n })} />
            <NumField label="Tank (gal)" value={v.truck.tank} onChange={(n) => setVehicle('truck', { tank: n })} />
            <label className="formfield"><span>Fuel</span>
              <select value={v.truck.fuel} onChange={(e) => setVehicle('truck', { fuel: e.target.value as 'diesel' | 'gas' })}><option value="diesel">Diesel</option><option value="gas">Gas</option></select>
            </label>
          </div>
          <div className="eyebrow">Side-by-side</div>
          <label className="formfield"><span>Label</span><input value={v.sxs.label} onChange={(e) => setVehicle('sxs', { label: e.target.value })} /></label>
          <div className="field-row three">
            <NumField label="MPG" value={v.sxs.mpg} onChange={(n) => setVehicle('sxs', { mpg: n })} />
            <NumField label="Tank (gal)" value={v.sxs.tank} onChange={(n) => setVehicle('sxs', { tank: n })} />
            <NumField label="Truck MPG towing it" value={v.sxs.towMpg} onChange={(n) => setVehicle('sxs', { towMpg: n })} />
          </div>
          <div className="eyebrow">Toy hauler</div>
          <div className="field-row">
            <NumField label="Truck MPG towing it" value={v.hauler.towMpg} onChange={(n) => setVehicle('hauler', { towMpg: n })} />
          </div>
        </div>
      )}
    </div>
  )
}

function NumField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [s, setS] = useState(String(value))
  return (
    <label className="formfield">
      <span>{label}</span>
      <input
        inputMode="decimal"
        value={s}
        onChange={(e) => {
          setS(e.target.value)
          const n = parseNum(e.target.value)
          if (n != null && n > 0) onChange(n)
        }}
      />
    </label>
  )
}
