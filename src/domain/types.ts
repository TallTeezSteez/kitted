// Row types mirror supabase/migrations/0001_init.sql one-to-one.

export type ConditionKey =
  | 'hiking' | 'rain' | 'snow' | 'bugs' | 'sun'
  | 'wife' | 'kids' | 'sxsIce' | 'fishing' | 'waterfowl' | 'blaze'
  | 'towSxs' | 'towHauler'

export type Scale = 'day' | 'night' | 'person'
export type ListKind = 'gear' | 'build'
export type SystemList = 'campmenu' | 'packing'

interface Base {
  id: string
  updated_at?: string
}

interface BuiltinRow extends Base {
  position: number
  builtin_key: string | null
  deleted_at: string | null
}

export interface Category extends BuiltinRow {
  name: string
  icon: string | null
}

export interface List extends BuiltinRow {
  category_id: string | null
  name: string
  kind: ListKind
  system: SystemList | null
}

export interface Section extends BuiltinRow {
  list_id: string
  name: string
  note: string | null
}

/** Built-in tags come from the DB (seed_builtin_tags); custom ones have builtin_key null. */
export interface Tag extends BuiltinRow {
  name: string
  /** color token: 'amber' | 'blue' | 'teal' | 'neutral' (the .tc-<color> classes in app.css) */
  color: string
  icon: string | null
}

export interface Item extends BuiltinRow {
  section_id: string
  name: string
  qty: number
  price: number | null
  link: string | null
  photo: string | null
  notes: string | null
  weight_oz: number | null
  checked: boolean
  scale: Scale | null
  condition: ConditionKey | null
  attachments: string[]
  ammo_used: string | null
  /** ids of tags on this item; ids of deleted/unknown tags are ignored on read */
  tag_ids: string[]
}

export interface Trip extends Base {
  name: string
  trip_date: string | null
  config: TripConfig
  created_at: string
}

export interface ShoppingItem extends Base {
  name: string
  qty: number
  price: number | null
  link: string | null
  source: string | null
  in_cart: boolean
  position: number
}

export interface Rule extends Base {
  condition: ConditionKey | 'always'
  message: string
  add_to_shopping: boolean
  enabled: boolean
  position: number
}

export type TripPreset = 'day' | 'weekend' | 'medium' | 'long' | 'custom'

export interface CalcState {
  preset: TripPreset
  nights: number
  conditions: Partial<Record<ConditionKey, boolean>>
  kidsCount: number
  destZip?: string
}

export interface GasState {
  from?: string
  to?: string
  miles?: number | null
  roundTrip?: boolean
  price?: number | null
  priceSource?: string
  sxsMiles?: number | null
  sxsPrice?: number | null
}

export interface Vehicles {
  truck: { label: string; mpg: number; tank: number; fuel: 'diesel' | 'gas' }
  sxs: { label: string; mpg: number; tank: number; towMpg: number; fuel: 'diesel' | 'gas' }
  hauler: { towMpg: number }
}

export interface Settings {
  user_id?: string
  theme: 'mocha' | 'dark' | 'light' | 'system'
  advanced: boolean
  base_hue: number
  tagline: string
  zip: string | null
  owm_key: string | null
  show_weights: boolean
  onboarded: boolean
  /** set once by the claim_seed() RPC; never changed by the client */
  seeded?: boolean
  vehicles: Vehicles
  calc: CalcState
  gas: GasState
  updated_at?: string
}

export interface TripConfig {
  calc: CalcState
  gas: GasState
  /** builtin_key-or-id of checked items in the Camp Menu / Packing lists at save time */
  menuChecked: string[]
  packingChecked: string[]
}

export type TableName =
  | 'categories' | 'lists' | 'sections' | 'items' | 'tags'
  | 'trips' | 'shopping_items' | 'rules'

export interface RowMap {
  categories: Category
  lists: List
  sections: Section
  items: Item
  tags: Tag
  trips: Trip
  shopping_items: ShoppingItem
  rules: Rule
}

export type Tables = { [K in TableName]: Record<string, RowMap[K]> }
