// Trip Calculator math. Pure functions — the screens only render these results.

import type { CalcState, ConditionKey, GasState, Item, TripPreset, Vehicles } from './types'

export const PRESETS: { key: Exclude<TripPreset, 'custom'>; label: string; sub: string; nights: number; icon: string }[] = [
  { key: 'day', label: 'Day Hunt', sub: 'Out and back', nights: 0, icon: 'sun' },
  { key: 'weekend', label: 'Weekend', sub: '1–3 days', nights: 1, icon: 'tent' },
  { key: 'medium', label: 'Medium', sub: '3–7 days', nights: 3, icon: 'mountain' },
  { key: 'long', label: 'Long haul', sub: '7+ days', nights: 7, icon: 'calendar' },
]

/** Custom night counts still highlight the preset whose range they fall in. */
export function presetFor(nights: number): Exclude<TripPreset, 'custom'> {
  if (nights <= 0) return 'day'
  if (nights <= 2) return 'weekend'
  if (nights <= 6) return 'medium'
  return 'long'
}

export interface TripShape {
  nights: number
  days: number
  adults: number
  kids: number
  people: number
  on: (k: ConditionKey) => boolean
}

export function tripShape(c: CalcState): TripShape {
  const nights = Math.max(0, c.nights)
  const on = (k: ConditionKey) => !!c.conditions[k]
  const adults = 1 + (on('wife') ? 1 : 0)
  const kids = on('kids') ? Math.max(1, c.kidsCount || 1) : 0
  return { nights, days: nights + 1, adults, kids, people: adults + kids, on }
}

export interface PlanLine {
  key: string
  label: string
  value: number
  unit: string
  detail: string
  /** name to use when adding to the shopping list */
  shop?: string
}

export function computePlan(c: CalcState): { shape: TripShape; meals: PlanLine[]; supplies: PlanLine[] } {
  const t = tripShape(c)
  const { nights, days, people, on } = t
  const overnight = nights > 0

  const breakfasts = nights
  const lunches = days
  const dinners = nights
  const meals: PlanLine[] = [
    { key: 'breakfast', label: breakfasts === 1 ? 'Breakfast' : 'Breakfasts', value: breakfasts, unit: '', detail: `${breakfasts * people} servings` },
    { key: 'lunch', label: lunches === 1 ? 'Lunch' : 'Lunches', value: lunches, unit: '', detail: `${lunches * people} servings` },
    { key: 'dinner', label: dinners === 1 ? 'Dinner' : 'Dinners', value: dinners, unit: '', detail: `${dinners * people} servings` },
    { key: 'snack', label: 'Snack packs', value: days * people * 2, unit: '', detail: '2 per person per day' },
  ]

  // water: 1 gal/adult/day, ¾ gal/kid/day, +½ gal/day camp use, +40% for heat/hiking
  const heat = on('sun') || on('hiking') ? 1.4 : 1
  const water = Math.ceil((t.adults * 1 + t.kids * 0.75) * days * heat + (overnight ? 0.5 * days : 0))
  const ice = overnight ? Math.ceil(days * 0.75) + 1 + (on('sxsIce') ? Math.ceil(days / 2) : 0) : 1 + (on('sxsIce') ? 1 : 0)
  const cookedMeals = breakfasts + dinners
  const propane = overnight ? Math.max(1, Math.ceil(cookedMeals / 3)) + (on('snow') ? nights : 0) : 0
  const firewood = overnight ? nights * 2 : 0
  const tp = Math.ceil((people * days) / 4) + 1

  const supplies: PlanLine[] = [
    { key: 'water', label: 'Water', value: water, unit: 'gal', detail: `${Math.ceil(water / 7)} × 7-gal jug${water > 7 ? 's' : ''}`, shop: `Drinking water (${water} gal)` },
    { key: 'ice', label: 'Ice', value: ice, unit: 'bags', detail: on('sxsIce') ? 'incl. side-by-side cooler' : '10 lb bags', shop: `Ice, 10 lb bags` },
    ...(propane ? [{ key: 'propane', label: 'Propane', value: propane, unit: '1 lb', detail: on('snow') ? 'incl. heater' : 'stove cylinders', shop: 'Propane, 1 lb cylinders' }] : []),
    ...(firewood ? [{ key: 'firewood', label: 'Firewood', value: firewood, unit: 'bundles', detail: 'buy local', shop: 'Firewood bundles' }] : []),
    { key: 'tp', label: 'Toilet paper', value: tp, unit: 'rolls', detail: 'plus wipes', shop: 'Toilet paper' },
    { key: 'trash', label: 'Trash bags', value: days + 1, unit: '', detail: 'contractor bags', shop: 'Contractor trash bags' },
  ]
  if (on('bugs')) supplies.push({ key: 'thermacell', label: 'Bug repellent refills', value: nights + 1, unit: '', detail: 'one per evening', shop: 'Mosquito repellent refills' })
  if (on('sun')) supplies.push({ key: 'sunscreen', label: 'Sunscreen', value: Math.max(1, Math.ceil(people / 3)), unit: 'bottles', detail: 'SPF 50', shop: 'Sunscreen, SPF 50' })
  if (on('snow')) supplies.push({ key: 'warmers', label: 'Hand warmers', value: people * days * 2, unit: 'pairs', detail: '2 pairs per person per day', shop: 'Hand warmers' })
  return { shape: t, meals, supplies: supplies.filter((s) => s.value > 0) }
}

/** Quantity to pack for an item that scales with the trip. */
export function scaledQty(item: Pick<Item, 'qty' | 'scale'>, t: TripShape): number {
  if (item.scale === 'day') return item.qty * t.days
  if (item.scale === 'night') return item.qty * Math.max(1, t.nights)
  if (item.scale === 'person') return item.qty * t.people
  return item.qty
}

/** Is an item relevant this trip? (no condition, or its condition is on) */
export const neededThisTrip = (item: Pick<Item, 'condition'>, t: TripShape) => !item.condition || t.on(item.condition)

// ─── gas ──────────────────────────────────────────────────────
export interface GasResult {
  mpg: number
  mpgNote: string
  miles: number
  gallons: number
  cost: number | null
  range: number
  fills: number
  sxsGallons: number
  sxsCost: number | null
  sxsTanks: number
}

export function computeGas(g: GasState, v: Vehicles, towSxs: boolean, towHauler: boolean): GasResult {
  const towing: [number, string][] = []
  if (towSxs) towing.push([v.sxs.towMpg, 'towing side-by-side'])
  if (towHauler) towing.push([v.hauler.towMpg, 'towing toy hauler'])
  const [mpg, mpgNote] = towing.length
    ? towing.reduce((a, b) => (b[0] < a[0] ? b : a))
    : [v.truck.mpg, 'unloaded']
  const oneWay = Math.max(0, g.miles ?? 0)
  const miles = g.roundTrip === false ? oneWay : oneWay * 2
  const gallons = mpg > 0 ? miles / mpg : 0
  const range = mpg * v.truck.tank
  const sxsMiles = Math.max(0, g.sxsMiles ?? 0)
  const sxsGallons = v.sxs.mpg > 0 ? sxsMiles / v.sxs.mpg : 0
  return {
    mpg, mpgNote, miles, gallons,
    cost: g.price ? gallons * g.price : null,
    range,
    fills: range > 0 ? Math.max(0, Math.ceil(miles / range) - 1) : 0,
    sxsGallons,
    sxsCost: g.sxsPrice ? sxsGallons * g.sxsPrice : null,
    sxsTanks: v.sxs.tank > 0 ? sxsGallons / v.sxs.tank : 0,
  }
}
