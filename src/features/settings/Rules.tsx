import { useState } from 'react'
import { CONDITIONS, CONDITION_BY_KEY } from '../../domain/conditions'
import type { ConditionKey } from '../../domain/types'
import { addRule, deleteRule, updateRule } from '../../state/actions'
import { useStore } from '../../state/store'
import { Icon } from '../../ui/Icon'
import { openSheet } from '../../ui/overlay'
import { Toggle } from '../../ui/Toggle'

export const openRules = () => openSheet((close) => <Rules close={close} />)

function Rules({ close }: { close: () => void }) {
  const rules = Object.values(useStore((s) => s.t.rules)).sort((a, b) => a.position - b.position)
  const [cond, setCond] = useState<ConditionKey | 'always'>('rain')
  const [msg, setMsg] = useState('')
  const [shop, setShop] = useState(false)
  return (
    <div className="dialog wide">
      <header>
        <div>
          <div className="eyebrow">Rules</div>
          <h2 className="dlg-title">Reminders tied to trip conditions</h2>
        </div>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <p className="hint">When a condition is on in the Trip Calculator, its reminders show up there — and can go straight onto the shopping list.</p>

      <form
        className="rule-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!msg.trim()) return
          addRule(cond, msg.trim(), shop)
          setMsg('')
          setShop(false)
        }}
      >
        <label className="formfield">
          <span>When</span>
          <select value={cond} onChange={(e) => setCond(e.target.value as ConditionKey | 'always')}>
            <option value="always">Every trip</option>
            {CONDITIONS.map((c) => <option key={c.key} value={c.key}>{c.question}</option>)}
          </select>
        </label>
        <label className="formfield">
          <span>Remind me to…</span>
          <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. Treat clothes with permethrin" />
        </label>
        <label className="check-line">
          <input type="checkbox" checked={shop} onChange={(e) => setShop(e.target.checked)} /> Also add it to the shopping list
        </label>
        <button className="btn primary" type="submit" disabled={!msg.trim()}><Icon name="plus" size={18} /> Add rule</button>
      </form>

      <div className="rule-list">
        {rules.map((r) => (
          <div key={r.id} className={`rule ${r.enabled ? '' : 'off'}`}>
            <Toggle checked={r.enabled} onChange={(e) => updateRule(r.id, { enabled: e.target.checked })} aria-label="Enabled" />
            <div className="rule-text">
              <span className="cond">{r.condition === 'always' ? 'Every trip' : CONDITION_BY_KEY[r.condition]?.tag}</span>
              <span>{r.message}</span>
              {r.add_to_shopping && <span className="muted small"> · adds to shopping</span>}
            </div>
            <button className="iconbtn small ghost" onClick={() => deleteRule(r.id)} aria-label="Delete rule"><Icon name="trash" size={16} /></button>
          </div>
        ))}
        {!rules.length && <p className="muted small">No rules yet.</p>}
      </div>
      </div>
    </div>
  )
}
