// "Edit details…" and, for build lists, "Edit build…" (adds Attachments + Ammo used).

import { useMemo, useRef, useState } from 'react'
import { CONDITIONS } from '../../domain/conditions'
import type { ConditionKey, Item, Scale } from '../../domain/types'
import { compressImage, fmtWeight, parseNum, safeUrl } from '../../lib/format'
import { deleteItem, updateItem } from '../../state/actions'
import { buildIndex, buildRegistry, buildTags, isBuildList, itemsOfList, listLabel } from '../../state/registry'
import { useStore } from '../../state/store'
import { Icon } from '../../ui/Icon'
import { openSheet, toast } from '../../ui/overlay'
import { TagToggle } from '../../ui/TagChip'
import { openMoveItem } from './MoveItem'

export function openItemEditor(itemId: string) {
  openSheet((close) => <ItemEditor itemId={itemId} close={close} />)
}

function ItemEditor({ itemId, close }: { itemId: string; close: () => void }) {
  const item = useStore((s) => s.t.items[itemId])
  const t = useStore((s) => s.t)
  const reg = buildRegistry(t)
  const idx = buildIndex(t)
  const tags = buildTags(t)
  const listId = item ? idx.listOfItem[item.id] : undefined
  const list = listId ? reg.listById[listId] : undefined
  const isBuild = isBuildList(list)

  const [d, setD] = useState(() => ({
    name: item?.name ?? '',
    qty: item?.qty ?? 1,
    price: item?.price?.toString() ?? '',
    link: item?.link ?? '',
    notes: item?.notes ?? '',
    lb: item?.weight_oz ? String(Math.floor(item.weight_oz / 16) || '') : '',
    oz: item?.weight_oz ? String(Math.round((item.weight_oz % 16) * 100) / 100 || '') : '',
    photo: item?.photo ?? null,
    condition: item?.condition ?? '',
    scale: item?.scale ?? '',
    attachments: item?.attachments ?? [],
    ammo: item?.ammo_used ?? '',
    tag_ids: item?.tag_ids ?? [],
  }))
  const [att, setAtt] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  // Ammo cross-reference: items in non-build lists of the same category (e.g. Armory → Ammo & Arrows)
  const ammoOptions = useMemo(() => {
    if (!isBuild || !list?.category_id) return [] as { name: string; checked: boolean; list: string }[]
    const node = reg.tree.find((n) => n.category.id === list.category_id)
    return (node?.lists ?? [])
      .filter((l) => !isBuildList(l))
      .flatMap((l) => itemsOfList(idx, l.id).map((i) => ({ name: i.name, checked: i.checked, list: l.name })))
  }, [isBuild, list, reg, idx])

  if (!item) return null
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((p) => ({ ...p, [k]: v }))

  const save = () => {
    if (!d.name.trim()) return toast('Give it a name')
    // Weight of ONE item. Totals (× qty) are computed for display only, never stored.
    const w = Math.round(((parseNum(d.lb) ?? 0) * 16 + (parseNum(d.oz) ?? 0)) * 100) / 100
    const pendingAtt = att.trim()
    const changes: Partial<Item> = {
      name: d.name.trim(),
      qty: Math.max(1, Math.round(d.qty)),
      price: parseNum(d.price),
      link: d.link.trim() ? safeUrl(d.link) : null,
      notes: d.notes.trim() || null,
      weight_oz: w > 0 ? w : null,
      photo: d.photo,
      condition: (d.condition || null) as ConditionKey | null,
      scale: (d.scale || null) as Scale | null,
      tag_ids: d.tag_ids,
    }
    if (d.link.trim() && !changes.link) return toast('That link doesn’t look like a web address')
    if (isBuild) {
      changes.attachments = pendingAtt ? [...d.attachments, pendingAtt] : d.attachments
      changes.ammo_used = d.ammo.trim() || null
    }
    updateItem(item.id, changes)
    close()
  }

  const onPhoto = async (f: File | undefined) => {
    if (!f) return
    try {
      set('photo', await compressImage(f))
    } catch {
      toast('Couldn’t read that image')
    }
  }

  const eachOz = (parseNum(d.lb) ?? 0) * 16 + (parseNum(d.oz) ?? 0)

  const matchedAmmo = d.ammo
    ? ammoOptions.filter((a) =>
        d.ammo.toLowerCase().split(';').map((s) => s.trim()).filter(Boolean)
          .some((part) => a.name.toLowerCase().includes(part) || part.includes(a.name.toLowerCase())),
      )
    : []

  return (
    <form className="dialog wide editor" onSubmit={(e) => (e.preventDefault(), save())}>
      <header>
        <div>
          <div className="eyebrow">{isBuild ? 'Edit build' : 'Edit details'}</div>
          <div className="editor-where">{listId ? listLabel(reg, listId) : ''} › {t.sections[item.section_id]?.name}</div>
        </div>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <label className="formfield">
        <span>Name</span>
        <input value={d.name} onChange={(e) => set('name', e.target.value)} autoFocus />
      </label>

      <div className="field-row">
        <div className="formfield">
          <span>Quantity</span>
          <div className="stepper">
            <button type="button" onClick={() => set('qty', Math.max(1, d.qty - 1))} aria-label="Less"><Icon name="minus" size={16} /></button>
            <input inputMode="numeric" value={d.qty} onChange={(e) => set('qty', Math.max(1, parseInt(e.target.value) || 1))} />
            <button type="button" onClick={() => set('qty', d.qty + 1)} aria-label="More"><Icon name="plus" size={16} /></button>
          </div>
        </div>
        <label className="formfield">
          <span>Price</span>
          <input inputMode="decimal" placeholder="$0.00" value={d.price} onChange={(e) => set('price', e.target.value)} />
        </label>
      </div>

      <div className="field-row">
        <label className="formfield">
          <span>Weight each · lb</span>
          <input inputMode="decimal" placeholder="0" value={d.lb} onChange={(e) => set('lb', e.target.value)} />
        </label>
        <label className="formfield">
          <span>oz</span>
          <input inputMode="decimal" placeholder="0" value={d.oz} onChange={(e) => set('oz', e.target.value)} />
        </label>
      </div>
      {d.qty > 1 && eachOz > 0 && <p className="hint">{fmtWeight(eachOz)} each × {d.qty} = {fmtWeight(eachOz * d.qty)} total</p>}

      {isBuild && (
        <div className="build-box">
          <div className="formfield">
            <span>Attachments</span>
            <div className="chips">
              {d.attachments.map((a, i) => (
                <span key={i} className="fchip on">
                  {a}
                  <button type="button" aria-label={`Remove ${a}`} onClick={() => set('attachments', d.attachments.filter((_, j) => j !== i))}>
                    <Icon name="x" size={14} />
                  </button>
                </span>
              ))}
            </div>
            <div className="inline-add">
              <input
                placeholder="Scope, sling, light, sights…"
                value={att}
                onChange={(e) => setAtt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && att.trim()) {
                    e.preventDefault()
                    set('attachments', [...d.attachments, att.trim()])
                    setAtt('')
                  }
                }}
              />
              <button type="button" className="btn soft" disabled={!att.trim()} onClick={() => (set('attachments', [...d.attachments, att.trim()]), setAtt(''))}>
                Add
              </button>
            </div>
          </div>
          <label className="formfield">
            <span>Ammo used</span>
            <input list={`ammo-${item.id}`} placeholder="e.g. 6.5 Creedmoor, 143 gr ELD-X" value={d.ammo} onChange={(e) => set('ammo', e.target.value)} />
            <datalist id={`ammo-${item.id}`}>
              {ammoOptions.map((a, i) => <option key={i} value={a.name} />)}
            </datalist>
          </label>
          {d.ammo && (
            <p className="hint">
              {matchedAmmo.length
                ? matchedAmmo.map((m) => `${m.checked ? '✓' : '○'} ${m.name} (${m.list})`).join(' · ')
                : 'Not found in your ammo lists yet.'}
            </p>
          )}
        </div>
      )}

      <label className="formfield">
        <span>Notes</span>
        <textarea rows={2} value={d.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Anything worth remembering" />
      </label>

      {tags.tags.length > 0 && (
        <div className="formfield">
          <span>Tags</span>
          <div className="chips" role="group" aria-label="Tags">
            {tags.tags.map((tg) => {
              const on = d.tag_ids.includes(tg.id)
              return (
                <TagToggle
                  key={tg.id}
                  tag={tg}
                  on={on}
                  onClick={() => set('tag_ids', on ? d.tag_ids.filter((x) => x !== tg.id) : [...d.tag_ids, tg.id])}
                />
              )
            })}
          </div>
        </div>
      )}

      <label className="formfield">
        <span>Link</span>
        <input inputMode="url" placeholder="https://" value={d.link} onChange={(e) => set('link', e.target.value)} />
      </label>

      <div className="field-row">
        <label className="formfield">
          <span>Needed when</span>
          <select value={d.condition} onChange={(e) => set('condition', e.target.value)}>
            <option value="">Every trip</option>
            {CONDITIONS.map((c) => <option key={c.key} value={c.key}>{c.tag}</option>)}
          </select>
        </label>
        <label className="formfield">
          <span>Quantity scales</span>
          <select value={d.scale} onChange={(e) => set('scale', e.target.value)}>
            <option value="">Fixed</option>
            <option value="day">Per day</option>
            <option value="night">Per night</option>
            <option value="person">Per person</option>
          </select>
        </label>
      </div>

      <div className="formfield">
        <span>Photo</span>
        <div className="photo-row">
          {d.photo ? <img className="photo-preview" src={d.photo} alt="" /> : <div className="photo-empty"><Icon name="camera" /></div>}
          <div className="photo-actions">
            <button type="button" className="btn soft" onClick={() => fileRef.current?.click()}>{d.photo ? 'Replace' : 'Add photo'}</button>
            {d.photo && <button type="button" className="btn ghost" onClick={() => set('photo', null)}>Remove</button>}
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
        </div>
      </div>
      </div>
      <footer className="spread">
        <div className="row gap-s">
          <button type="button" className="btn ghost danger-text" onClick={() => (deleteItem(item.id), close())}>
            <Icon name="trash" size={18} /> Delete
          </button>
          <button type="button" className="btn ghost" onClick={() => (close(), openMoveItem(item.id))}>
            <Icon name="move" size={18} /> Move
          </button>
        </div>
        <button type="submit" className="btn primary">Save</button>
      </footer>
    </form>
  )
}
