import { useState } from 'react'
import { parseNum } from '../../lib/format'
import { addItem, addSection } from '../../state/actions'
import { useIndex, useRegistry } from '../../state/registry'
import { Icon } from '../../ui/Icon'
import { openSheet, promptDialog, toast } from '../../ui/overlay'

export function openAddItem(listId: string, sectionId?: string) {
  openSheet((close) => <AddItem listId={listId} sectionId={sectionId} close={close} />)
}

function AddItem({ listId, sectionId, close }: { listId: string; sectionId?: string; close: () => void }) {
  const reg = useRegistry()
  const idx = useIndex()
  const sections = idx.sectionsByList[listId] ?? []
  const [sec, setSec] = useState(sectionId ?? sections[0]?.id ?? '')
  const [name, setName] = useState('')
  const [qty, setQty] = useState(1)
  const [price, setPrice] = useState('')
  const [notes, setNotes] = useState('')

  const submit = (again: boolean) => {
    if (!name.trim()) return
    let target = sec
    if (!target) target = addSection(listId, 'General')
    addItem(target, { name: name.trim(), qty, price: parseNum(price), notes: notes.trim() || null })
    toast(`Added “${name.trim()}”`)
    if (again) {
      setName('')
      setQty(1)
      setPrice('')
      setNotes('')
    } else close()
  }

  return (
    <form className="dialog" onSubmit={(e) => (e.preventDefault(), submit(false))}>
      <header>
        <div>
          <div className="eyebrow">Add item</div>
          <h2 className="dlg-title">{reg.listById[listId]?.name}</h2>
        </div>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <label className="formfield">
        <span>Item</span>
        <input autoFocus value={name} placeholder="What is it?" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="field-row">
        <div className="formfield">
          <span>Quantity</span>
          <div className="stepper">
            <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Less"><Icon name="minus" size={16} /></button>
            <input inputMode="numeric" value={qty} onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))} />
            <button type="button" onClick={() => setQty(qty + 1)} aria-label="More"><Icon name="plus" size={16} /></button>
          </div>
        </div>
        <label className="formfield">
          <span>Price (optional)</span>
          <input inputMode="decimal" placeholder="$" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
      </div>
      <label className="formfield">
        <span>Section</span>
        <select
          value={sec}
          onChange={async (e) => {
            if (e.target.value === '__new') {
              const n = await promptDialog({ title: 'New section', label: 'Section name' })
              if (n) setSec(addSection(listId, n))
            } else setSec(e.target.value)
          }}
        >
          {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value="__new">+ New section…</option>
        </select>
      </label>
      <label className="formfield">
        <span>Notes (optional)</span>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      </div>
      <footer>
        <span className="grow" />
        <button type="button" className="btn ghost" disabled={!name.trim()} onClick={() => submit(true)}>Add another</button>
        <button type="submit" className="btn primary" disabled={!name.trim()}><Icon name="plus" size={18} /> Add item</button>
      </footer>
    </form>
  )
}
