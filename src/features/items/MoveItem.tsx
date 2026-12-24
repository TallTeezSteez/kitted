import { useState } from 'react'
import { addSection, moveItem } from '../../state/actions'
import { buildIndex, useRegistry } from '../../state/registry'
import { useStore } from '../../state/store'
import { Icon } from '../../ui/Icon'
import { openSheet, promptDialog, toast } from '../../ui/overlay'

export function openMoveItem(itemId: string) {
  openSheet((close) => <MoveItem itemId={itemId} close={close} />)
}

function MoveItem({ itemId, close }: { itemId: string; close: () => void }) {
  const reg = useRegistry()
  const t = useStore((s) => s.t)
  const idx = buildIndex(t)
  const item = t.items[itemId]
  const [listId, setListId] = useState<string>(idx.listOfItem[itemId] ?? reg.gearLists[0]?.id)
  if (!item) return null
  const sections = idx.sectionsByList[listId] ?? []

  const moveTo = (sectionId: string) => {
    const from = t.sections[item.section_id]
    moveItem(itemId, sectionId)
    close()
    toast(`Moved to ${reg.listById[listId]?.name} › ${useStore.getState().t.sections[sectionId]?.name}`, {
      label: 'Undo',
      run: () => from && moveItem(itemId, from.id),
    })
  }

  return (
    <div className="dialog">
      <header>
        <div>
          <div className="eyebrow">Move item</div>
          <h2 className="dlg-title">{item.name}</h2>
        </div>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <label className="formfield">
        <span>List</span>
        <select value={listId} onChange={(e) => setListId(e.target.value)}>
          {reg.moveTargets.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="formfield"><span>Section</span></div>
      <div className="pick-list">
        {sections.map((s) => (
          <button key={s.id} className="pick" disabled={s.id === item.section_id} onClick={() => moveTo(s.id)}>
            <span>{s.name}</span>
            {s.id === item.section_id ? <span className="muted small">current</span> : <Icon name="chev-right" size={18} />}
          </button>
        ))}
        <button
          className="pick pick-add"
          onClick={async () => {
            const name = await promptDialog({ title: 'New section', label: 'Section name', confirm: 'Create & move' })
            if (name) moveTo(addSection(listId, name))
          }}
        >
          <Icon name="plus" size={18} /> <span>New section…</span>
        </button>
      </div>
      </div>
    </div>
  )
}
