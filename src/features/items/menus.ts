// Context-menu definitions for items and sections — shared by gear lists, Camp Menu and Packing List.

import type { Item, Section } from '../../domain/types'
import { moneyShort } from '../../lib/format'
import {
  addShopping, deleteItem, deleteSection, duplicateItem, moveItemDir, moveSection,
  renameSection, resetListToDefaults, setSectionChecked, setSectionNote, sortSection, updateItem,
} from '../../state/actions'
import { buildRegistry, isBuildList } from '../../state/registry'
import { useStore } from '../../state/store'
import { confirmDialog, promptDialog, toast, type MenuItem } from '../../ui/overlay'
import { openItemEditor } from './ItemEditor'
import { openMoveItem } from './MoveItem'
import { openAddItem } from './AddItem'

export function itemMenu(item: Item, listId: string): MenuItem[] {
  const list = buildRegistry(useStore.getState().t).listById[listId]
  const build = isBuildList(list)
  return [
    { label: build ? 'Edit build…' : 'Edit details…', icon: build ? 'crosshair' : 'edit', onSelect: () => openItemEditor(item.id) },
    {
      label: 'Rename', icon: 'edit',
      onSelect: async () => {
        const name = await promptDialog({ title: 'Rename item', value: item.name })
        if (name) updateItem(item.id, { name })
      },
    },
    { label: 'Quantity +1', icon: 'plus', hint: `now ${item.qty}`, onSelect: () => updateItem(item.id, { qty: item.qty + 1 }) },
    { label: 'Quantity −1', icon: 'minus', disabled: item.qty <= 1, onSelect: () => updateItem(item.id, { qty: Math.max(1, item.qty - 1) }) },
    'sep',
    {
      label: 'Add to shopping list', icon: 'cart', hint: moneyShort(item.price),
      onSelect: () => {
        addShopping(item.name, { qty: item.qty, price: item.price, link: item.link, source: list?.name ?? null })
        toast(`Added “${item.name}” to shopping list`)
      },
    },
    { label: 'Move item…', icon: 'move', onSelect: () => openMoveItem(item.id) },
    { label: 'Duplicate', icon: 'copy', onSelect: () => duplicateItem(item.id) },
    { label: 'Move up', icon: 'up', onSelect: () => moveItemDir(item.id, 'up') },
    { label: 'Move down', icon: 'down', onSelect: () => moveItemDir(item.id, 'down') },
    'sep',
    {
      label: 'Delete', icon: 'trash', danger: true,
      onSelect: () => {
        deleteItem(item.id)
        toast(`Deleted “${item.name}”`, item.builtin_key
          ? { label: 'Undo', run: () => updateItem(item.id, { deleted_at: null }) }
          : undefined)
      },
    },
  ]
}

export function sectionMenu(section: Section): MenuItem[] {
  const list = useStore.getState().t.lists[section.list_id]
  return [
    { label: 'Add item…', icon: 'plus', onSelect: () => openAddItem(section.list_id, section.id) },
    {
      label: 'Rename section', icon: 'edit',
      onSelect: async () => {
        const name = await promptDialog({ title: 'Rename section', value: section.name })
        if (name) renameSection(section.id, name)
      },
    },
    {
      label: section.note ? 'Edit size / note' : 'Set size / note', icon: 'tag', hint: section.note ?? undefined,
      onSelect: async () => {
        const note = await promptDialog({
          title: 'Section size / note', label: 'Shown next to the section name',
          placeholder: 'e.g. 60L duffle, 2 bins', value: section.note ?? '', allowEmpty: true,
        })
        if (note !== null) setSectionNote(section.id, note)
      },
    },
    { header: 'Sort items' },
    { label: 'A → Z', icon: 'sort', onSelect: () => sortSection(section.id, 'az') },
    { label: 'Z → A', icon: 'sort', onSelect: () => sortSection(section.id, 'za') },
    { label: 'Unpacked first', icon: 'sort', onSelect: () => sortSection(section.id, 'unchecked') },
    { label: 'Price, high → low', icon: 'sort', onSelect: () => sortSection(section.id, 'price') },
    'sep',
    { label: 'Check all', icon: 'check', onSelect: () => setSectionChecked(section.id, true) },
    { label: 'Uncheck all', icon: 'reset', onSelect: () => setSectionChecked(section.id, false) },
    { label: 'Move section up', icon: 'up', onSelect: () => moveSection(section.id, 'up') },
    { label: 'Move section down', icon: 'down', onSelect: () => moveSection(section.id, 'down') },
    'sep',
    {
      label: 'Delete section', icon: 'trash', danger: true,
      onSelect: async () => {
        const ok = await confirmDialog({
          title: `Delete “${section.name}”?`,
          body: section.builtin_key
            ? 'Its items go with it. You can bring a built-in section back from Settings → Lists → Deleted built-ins.'
            : 'Its items go with it. This can’t be undone.',
          confirm: 'Delete', danger: true,
        })
        if (ok) deleteSection(section.id)
      },
    },
    ...(list?.builtin_key && list.system
      ? [{
          label: 'Reset this list to defaults', icon: 'rotate',
          onSelect: async () => {
            if (await confirmDialog({ title: `Reset ${list.name}?`, body: 'Replaces its sections and items with the starter set.', confirm: 'Reset', danger: true }))
              resetListToDefaults(list.id)
          },
        } as MenuItem]
      : []),
  ]
}
