// Admin-only: read-only view of exactly what a brand-new signup is seeded with.

import { useState } from 'react'
import { CONDITION_BY_KEY } from '../../domain/conditions'
import { parseListContent } from '../../catalog/parse'
import { CATALOG, SYSTEM_LISTS } from '../../catalog/structure'
import { Icon } from '../../ui/Icon'
import { openSheet } from '../../ui/overlay'

export const openDefaultsPreview = () => openSheet((close) => <DefaultsPreview close={close} />)

function DefaultsPreview({ close }: { close: () => void }) {
  const all = [
    ...CATALOG.flatMap((c) => c.lists.map((l) => ({ key: l.key, name: l.name, group: c.name, build: l.kind === 'build' }))),
    ...SYSTEM_LISTS.map((l) => ({ key: l.key, name: l.name, group: 'Trip tools', build: false })),
  ]
  const [key, setKey] = useState(all[0].key)
  const sections = parseListContent(key)
  const count = sections.reduce((a, s) => a + s.items.length, 0)
  const total = all.reduce((a, l) => a + parseListContent(l.key).reduce((b, s) => b + s.items.length, 0), 0)
  return (
    <div className="dialog wide">
      <header>
        <div>
          <div className="eyebrow">Admin · read-only</div>
          <h2 className="dlg-title">Default lists</h2>
        </div>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <p className="hint">{CATALOG.length} categories · {all.length} lists · {total} items. This is what a new signup sees.</p>
      <select value={key} onChange={(e) => setKey(e.target.value)}>
        {[...new Set(all.map((l) => l.group))].map((g) => (
          <optgroup key={g} label={g}>
            {all.filter((l) => l.group === g).map((l) => <option key={l.key} value={l.key}>{l.name}{l.build ? ' (build editor)' : ''}</option>)}
          </optgroup>
        ))}
      </select>
      <p className="muted small">{sections.length} sections · {count} items</p>
      <div className="preview-list">
        {sections.map((s) => (
          <div key={s.key}>
            <h4 className="eyebrow">{s.name}{s.note ? ` · ${s.note}` : ''}</h4>
            <ul>
              {s.items.map((i) => (
                <li key={i.key}>
                  {i.name}
                  {i.qty > 1 && <span className="qty">×{i.qty}</span>}
                  {i.scale && <span className="muted small"> /{i.scale}</span>}
                  {i.condition && <span className="cond">{CONDITION_BY_KEY[i.condition].tag}</span>}
                  {i.attachments.length > 0 && <span className="muted small"> — {i.attachments.join(', ')}</span>}
                  {i.ammo_used && <span className="muted small"> · {i.ammo_used}</span>}
                  {i.notes && <em className="muted small"> — {i.notes}</em>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      </div>
    </div>
  )
}
