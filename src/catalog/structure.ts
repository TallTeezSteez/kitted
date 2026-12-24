// The built-in catalog: which categories and lists a brand-new account gets.
// This is the ONLY place built-in structure is declared. After seeding, built-ins are
// ordinary rows in the user's tables — every UI surface reads those rows through
// src/state/registry.ts, never this file. (This file is read again only to seed,
// reset-to-defaults, and render the admin "View default lists" preview.)

import type { ListKind, SystemList } from '../domain/types'

export interface CatalogList {
  key: string
  name: string
  kind: ListKind
}

export interface CatalogCategory {
  key: string
  name: string
  icon: string
  lists: CatalogList[]
}

export interface CatalogSystemList {
  key: string
  name: string
  system: SystemList
}

/** Lists whose items are firearms/bows and get the "Edit build…" editor. Explicit, not by naming. */
export const BUILD_LIST_KEYS: ReadonlySet<string> = new Set([
  'rifles',
  'muzzleloadersowned',
  'bowsowned',
  'handguns',
])

const list = (key: string, name: string): CatalogList => ({
  key,
  name,
  kind: BUILD_LIST_KEYS.has(key) ? 'build' : 'gear',
})

export const CATALOG: CatalogCategory[] = [
  {
    key: 'vehicle', name: 'Vehicle Gear', icon: 'truck',
    lists: [
      list('always', 'Truck Gear'),
      list('rzr', 'Side x Side Gear'),
      list('duckboat', 'Duck Boat Gear'),
      list('toyhauler', 'Toy Hauler Gear'),
      list('trip', 'Rooftop Tent Gear'),
    ],
  },
  {
    key: 'packs', name: 'Gear & Packs', icon: 'backpack',
    lists: [
      list('edc', 'EDC Gear'),
      list('camera', 'Content/Camera Gear'),
      list('trailcam', 'Trail Camera Gear'),
      list('rangebag', 'Range Bag'),
      list('bowcase', 'Bow Case'),
      list('travelkit', 'Travel Kit'),
    ],
  },
  {
    key: 'hunting', name: 'Hunting', icon: 'target',
    lists: [
      list('huntarchery', 'Archery Gear'),
      list('huntmuzzleloader', 'Muzzleloader Gear'),
      list('huntrifle', 'Rifle Gear'),
      list('huntuniversal', 'Universal Hunting Gear'),
      list('backpacking', 'Backpacking Gear'),
      list('huntscouting', 'Scouting'),
      list('huntwaterfowl', 'Waterfowl Gear'),
      list('huntcalls', 'Calls'),
    ],
  },
  {
    key: 'outdoors', name: 'Outdoors', icon: 'tent',
    lists: [
      list('fishing', 'Fishing Gear'),
      list('campinggear', 'Camping Gear'),
    ],
  },
  {
    key: 'home', name: 'Home & Garage', icon: 'home',
    lists: [
      list('garagetools', 'Garage & Tools'),
      list('kitchenpantry', 'Kitchen & Pantry'),
      list('storageseasonal', 'Storage & Seasonal'),
      list('homeemergency', 'Home Emergency Kit'),
      list('housegames', 'Games'),
    ],
  },
  {
    key: 'armory', name: 'Armory', icon: 'crosshair',
    lists: [
      list('rifles', 'Rifles'),
      list('muzzleloadersowned', 'Muzzleloaders'),
      list('bowsowned', 'Bows'),
      list('handguns', 'Handguns'),
      list('optics', 'Optics'),
      list('ammo', 'Ammo & Arrows'),
    ],
  },
]

/** Lists that back the Camp Menu and Packing List tools. They have no category. */
export const SYSTEM_LISTS: CatalogSystemList[] = [
  { key: 'campmenu', name: 'Camp Menu', system: 'campmenu' },
  { key: 'packing', name: 'Packing List', system: 'packing' },
]

/** Built-in item tags. On Supabase these are seeded by public.seed_builtin_tags()
 *  (supabase/migrations/0003_item_tags.sql) — keep the two in step. */
export const BUILTIN_TAGS = [
  { key: 'maintenance', name: 'Maintenance', color: 'amber', icon: 'wrench' },
  { key: 'charge', name: 'Charge', color: 'blue', icon: 'battery' },
  { key: 'wash', name: 'Wash', color: 'teal', icon: 'droplet' },
] as const

/** Icons offered when creating/renaming a category. */
export const CATEGORY_ICONS = ['truck', 'backpack', 'target', 'tent', 'home', 'crosshair', 'fish', 'mountain', 'box'] as const
