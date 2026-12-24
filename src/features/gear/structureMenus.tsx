// Menus + dialogs for categories and lists (tabs). All option sets come from the registry.

import { useState } from 'react'
import { CATEGORY_ICONS } from '../../catalog/structure'
import type { Category, List, ListKind } from '../../domain/types'
import {
  addCategory, addList, addSection, deleteCategory, deleteList, moveCategory, moveList,
  moveListToCategory, renameCategory, renameList, resetListToDefaults, restoreDeletedItems,
  setListChecked, setListKind,
} from '../../state/actions'
import { go } from '../../state/prefs'
import { buildRegistry, isBuildList } from '../../state/registry'
import { useStore } from '../../state/store'
import { Icon } from '../../ui/Icon'
import { confirmDialog, openSheet, promptDialog, toast, type MenuItem } from '../../ui/overlay'
import { Toggle } from '../../ui/Toggle'

const reg = () => buildRegistry(useStore.getState().t)

// ─── dialogs ──────────────────────────────────────────────────
export function openCategoryDialog(existing?: Category) {
  openSheet((close) => <CategoryDialog existing={existing} close={close} />)
}

function CategoryDialog({ existing, close }: { existing?: Category; close: () => void }) {
  const [name, setName] = useState(existing?.name ?? '')
  const [icon, setIcon] = useState(existing?.icon ?? 'box')
  const save = () => {
    if (!name.trim()) return
    if (existing) renameCategory(existing.id, name.trim(), icon)
    else {
      addCategory(name.trim(), icon)
      toast(`Category “${name.trim()}” added — add a list to it next`)
    }
    close()
  }
  return (
    <form className="dialog" onSubmit={(e) => (e.preventDefault(), save())}>
      <header>
        <h2 className="dlg-title">{existing ? 'Edit category' : 'New category'}</h2>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <label className="formfield">
        <span>Name</span>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Shed Hunting" />
      </label>
      <div className="formfield">
        <span>Icon</span>
        <div className="icon-pick">
          {CATEGORY_ICONS.map((i) => (
            <button type="button" key={i} className={`tile ${icon === i ? 'on' : ''}`} onClick={() => setIcon(i)} aria-label={i}>
              <Icon name={i} />
            </button>
          ))}
        </div>
      </div>
      </div>
      <footer>
        <span className="grow" />
        <button type="button" className="btn ghost" onClick={close}>Cancel</button>
        <button type="submit" className="btn primary" disabled={!name.trim()}>Save</button>
      </footer>
    </form>
  )
}

export function openListDialog(opts: { existing?: List; categoryId?: string }) {
  openSheet((close) => <ListDialog {...opts} close={close} />)
}

function ListDialog({ existing, categoryId, close }: { existing?: List; categoryId?: string; close: () => void }) {
  const r = reg()
  const [name, setName] = useState(existing?.name ?? '')
  const [cat, setCat] = useState(existing?.category_id ?? categoryId ?? r.tree[0]?.category.id ?? '')
  const [kind, setKind] = useState<ListKind>(existing?.kind ?? 'gear')
  const save = () => {
    if (!name.trim() || !cat) return
    if (existing) {
      renameList(existing.id, name.trim())
      if (cat !== existing.category_id) moveListToCategory(existing.id, cat)
      if (kind !== existing.kind) setListKind(existing.id, kind)
    } else {
      const id = addList(cat, name.trim(), kind)
      go({ tab: 'gear', listId: id })
    }
    close()
  }
  return (
    <form className="dialog" onSubmit={(e) => (e.preventDefault(), save())}>
      <header>
        <h2 className="dlg-title">{existing ? 'Edit list' : 'New list'}</h2>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <label className="formfield">
        <span>Name</span>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Elk Camp" />
      </label>
      <label className="formfield">
        <span>Category</span>
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          {r.tree.map((n) => <option key={n.category.id} value={n.category.id}>{n.category.name}</option>)}
        </select>
      </label>
      <label className="switch-row">
        <span>
          <strong>Build editor</strong>
          <span className="hint">Items are firearms/bows with attachments and ammo, like Rifles or Bows.</span>
        </span>
        <Toggle inLabel checked={kind === 'build'} onChange={(e) => setKind(e.target.checked ? 'build' : 'gear')} />
      </label>
      </div>
      <footer>
        <span className="grow" />
        <button type="button" className="btn ghost" onClick={close}>Cancel</button>
        <button type="submit" className="btn primary" disabled={!name.trim() || !cat}>{existing ? 'Save' : 'Create list'}</button>
      </footer>
    </form>
  )
}

export function openDeleteCategory(c: Category) {
  openSheet((close) => <DeleteCategory c={c} close={close} />)
}

function DeleteCategory({ c, close }: { c: Category; close: () => void }) {
  const r = reg()
  const lists = r.tree.find((n) => n.category.id === c.id)?.lists ?? []
  const others = r.tree.filter((n) => n.category.id !== c.id)
  const [dest, setDest] = useState<string>(lists.length && others.length ? others[0].category.id : '')
  return (
    <div className="dialog">
      <header>
        <h2 className="dlg-title">Delete “{c.name}”?</h2>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        {lists.length > 0 ? (
        <>
          <p className="dialog-body">It has {lists.length} list{lists.length > 1 ? 's' : ''}: {lists.map((l) => l.name).join(', ')}.</p>
          <label className="formfield">
            <span>What happens to its lists?</span>
            <select value={dest} onChange={(e) => setDest(e.target.value)}>
              {others.map((n) => <option key={n.category.id} value={n.category.id}>Move them to {n.category.name}</option>)}
              <option value="">Delete them too</option>
            </select>
          </label>
        </>
      ) : (
        <p className="dialog-body">It’s empty.</p>
      )}
      {c.builtin_key && <p className="hint">Built-in — you can restore it later from Settings → Lists.</p>}
      </div>
      <footer>
        <span className="grow" />
        <button className="btn ghost" onClick={close}>Cancel</button>
        <button className="btn danger" onClick={() => { deleteCategory(c.id, dest || undefined); close(); go({ tab: 'gear' }) }}>Delete</button>
      </footer>
    </div>
  )
}

// ─── menus ────────────────────────────────────────────────────
export function categoryMenu(c: Category): MenuItem[] {
  return [
    { label: 'Add list here…', icon: 'plus', onSelect: () => openListDialog({ categoryId: c.id }) },
    { label: 'Rename / icon…', icon: 'edit', onSelect: () => openCategoryDialog(c) },
    { label: 'Move up', icon: 'up', onSelect: () => moveCategory(c.id, 'up') },
    { label: 'Move down', icon: 'down', onSelect: () => moveCategory(c.id, 'down') },
    'sep',
    { label: 'Delete category…', icon: 'trash', danger: true, onSelect: () => openDeleteCategory(c) },
  ]
}

export function listMenu(l: List): MenuItem[] {
  const r = reg()
  const cats = r.tree.filter((n) => n.category.id !== l.category_id)
  return [
    {
      label: 'Add section…', icon: 'plus',
      onSelect: async () => {
        const name = await promptDialog({ title: `New section in ${l.name}`, label: 'Section name', placeholder: 'e.g. Recovery gear' })
        if (name) addSection(l.id, name)
      },
    },
    {
      label: 'Rename', icon: 'edit',
      onSelect: async () => {
        const name = await promptDialog({ title: 'Rename list', value: l.name })
        if (name) renameList(l.id, name)
      },
    },
    { label: 'List settings…', icon: 'settings', hint: isBuildList(l) ? 'build' : undefined, onSelect: () => openListDialog({ existing: l }) },
    { label: 'Uncheck all (reset for next trip)', icon: 'reset', onSelect: () => setListChecked(l.id, false) },
    { label: 'Check all', icon: 'check', onSelect: () => setListChecked(l.id, true) },
    { label: 'Move left', icon: 'chev-left', onSelect: () => moveList(l.id, 'up') },
    { label: 'Move right', icon: 'chev-right', onSelect: () => moveList(l.id, 'down') },
    ...(cats.length ? [{ header: 'Move to category' } as MenuItem] : []),
    ...cats.map((n) => ({ label: n.category.name, icon: n.category.icon ?? 'folder', onSelect: () => moveListToCategory(l.id, n.category.id) })),
    'sep',
    ...(l.builtin_key
      ? [
          { label: 'Restore deleted items', icon: 'rotate', onSelect: () => restoreDeletedItems(l.id) },
          {
            label: 'Reset list to defaults…', icon: 'rotate',
            onSelect: async () => {
              if (await confirmDialog({ title: `Reset ${l.name}?`, body: 'Replaces its sections and items with the starter set. Your edits to this list are lost.', confirm: 'Reset list', danger: true }))
                resetListToDefaults(l.id)
            },
          } as MenuItem,
        ]
      : []),
    {
      label: 'Delete list', icon: 'trash', danger: true,
      onSelect: async () => {
        const ok = await confirmDialog({
          title: `Delete “${l.name}”?`,
          body: l.builtin_key ? 'You can restore it from Settings → Lists → Deleted built-ins.' : 'Its sections and items go with it. This can’t be undone.',
          confirm: 'Delete list', danger: true,
        })
        if (ok) { deleteList(l.id); go({ tab: 'gear' }) }
      },
    },
  ]
}
